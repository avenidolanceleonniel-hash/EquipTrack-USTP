
const { db } = require('../config/db');

const getBorrowingRequests = async (req, res) => {
    try {
        const [requests] = await db.execute(`
            SELECT
                br.request_id,
                br.student_id,
                br.purpose,
                br.requested_date,
                br.due_date,
                br.request_status,
                br.approved_by,
                br.approved_by_user_id,
                br.approved_at,
                CASE
                    WHEN ua.role = 'Admin'
                        THEN CONCAT('Administrator (', ua.username, ')')
                    WHEN approver_staff.staff_id IS NOT NULL
                        THEN CONCAT(approver_staff.first_name, ' ', approver_staff.last_name)
                    ELSE ua.username
                END AS approved_by_name,
                br.remarks,
                br.created_at,
                CONCAT(s.first_name, ' ',
                    COALESCE(CONCAT(s.middle_name, ' '), ''),
                    s.last_name) AS student_name,
                s.student_number
            FROM borrowing_requests br
            INNER JOIN students s
                ON br.student_id = s.student_id
            LEFT JOIN user_accounts ua
                ON br.approved_by_user_id = ua.user_id
            LEFT JOIN staff approver_staff
                ON ua.staff_id = approver_staff.staff_id
            ORDER BY br.request_id DESC
        `);

        const [details] = await db.execute(`
            SELECT
                bd.detail_id,
                bd.request_id,
                bd.equipment_id,
                bd.quantity_requested,
                bd.quantity_released,
                bd.quantity_returned,
                e.equipment_name
            FROM borrowing_details bd
            INNER JOIN equipment e
                ON bd.equipment_id = e.equipment_id
            ORDER BY bd.detail_id ASC
        `);

        const borrowingRequests = requests.map(request => ({
            ...request,
            items: details.filter(
                item => item.request_id === request.request_id
            )
        }));

        res.json({
            success: true,
            requests: borrowingRequests
        });

    } catch (error) {
        console.error('Get borrowing requests error:', error);

        res.status(500).json({
            success: false,
            message: 'Failed to load borrowing requests.'
        });
    }
};

const getBorrowingOptions = async (req, res) => {
    try {
        const [students] = await db.execute(`
            SELECT
                student_id,
                student_number,
                first_name,
                middle_name,
                last_name
            FROM students
            ORDER BY last_name, first_name
        `);

        const [equipment] = await db.execute(`
            SELECT
                equipment_id,
                equipment_name,
                total_quantity,
                available_quantity,
                equipment_status
            FROM equipment
            WHERE equipment_status = 'Available'
              AND available_quantity > 0
              AND is_archived = 0
            ORDER BY equipment_name
        `);

        res.json({
            success: true,
            students,
            equipment
        });

    } catch (error) {
        console.error('Get borrowing options error:', error);

        res.status(500).json({
            success: false,
            message: 'Failed to load student and equipment options.'
        });
    }
};

const createBorrowingRequest = async (req, res) => {
    const {
        student_id,
        purpose,
        requested_date,
        due_date,
        remarks,
        items
    } = req.body;

    const studentId = Number(student_id);

    if (!Number.isInteger(studentId) || studentId <= 0) {
        return res.status(400).json({
            success: false,
            message: 'Please select a valid student.'
        });
    }

    if (!requested_date || !due_date) {
        return res.status(400).json({
            success: false,
            message: 'Borrow date and due date are required.'
        });
    }

    const borrowDate = new Date(`${requested_date}T00:00:00`);
    const dueDate = new Date(`${due_date}T00:00:00`);

    if (
        Number.isNaN(borrowDate.getTime()) ||
        Number.isNaN(dueDate.getTime()) ||
        dueDate < borrowDate
    ) {
        return res.status(400).json({
            success: false,
            message: 'Please provide valid dates. Due date cannot be earlier than borrow date.'
        });
    }

    if (!Array.isArray(items) || items.length === 0) {
        return res.status(400).json({
            success: false,
            message: 'Please add at least one equipment item.'
        });
    }

    const requestedItems = [];
    const equipmentIds = new Set();

    for (const item of items) {
        const equipmentId = Number(item.equipment_id);
        const quantity = Number(item.quantity_requested);

        if (
            !Number.isInteger(equipmentId) ||
            equipmentId <= 0 ||
            !Number.isInteger(quantity) ||
            quantity <= 0
        ) {
            return res.status(400).json({
                success: false,
                message: 'Each equipment item must have a valid equipment selection and positive quantity.'
            });
        }

        if (equipmentIds.has(equipmentId)) {
            return res.status(400).json({
                success: false,
                message: 'Please select each equipment item only once.'
            });
        }

        equipmentIds.add(equipmentId);

        requestedItems.push({
            equipmentId,
            quantity
        });
    }

    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        const [students] = await connection.execute(
            'SELECT student_id FROM students WHERE student_id = ?',
            [studentId]
        );

        if (students.length === 0) {
            await connection.rollback();

            return res.status(404).json({
                success: false,
                message: 'Selected student was not found.'
            });
        }

        for (const item of requestedItems) {
            const [equipmentRows] = await connection.execute(`
                SELECT
                    equipment_id,
                    equipment_name,
                    available_quantity,
                    equipment_status
                FROM equipment
                WHERE equipment_id = ?
                  AND is_archived = 0
                FOR UPDATE
            `, [item.equipmentId]);

            if (equipmentRows.length === 0) {
                await connection.rollback();

                return res.status(404).json({
                    success: false,
                    message: 'One of the selected equipment items was not found.'
                });
            }

            const equipment = equipmentRows[0];

            if (
                equipment.equipment_status !== 'Available' ||
                item.quantity > equipment.available_quantity
            ) {
                await connection.rollback();

                return res.status(400).json({
                    success: false,
                    message: `${equipment.equipment_name} does not have enough available quantity.`
                });
            }
        }

        const [result] = await connection.execute(`
            INSERT INTO borrowing_requests (
                student_id,
                purpose,
                requested_date,
                due_date,
                request_status,
                remarks
            )
            VALUES (?, ?, ?, ?, 'Pending', ?)
        `, [
            studentId,
            purpose?.trim() || null,
            requested_date,
            due_date,
            remarks?.trim() || null
        ]);

        for (const item of requestedItems) {
            await connection.execute(`
                INSERT INTO borrowing_details (
                    request_id,
                    equipment_id,
                    quantity_requested,
                    quantity_released,
                    quantity_returned
                )
                VALUES (?, ?, ?, 0, 0)
            `, [
                result.insertId,
                item.equipmentId,
                item.quantity
            ]);
        }

        await connection.commit();

        res.status(201).json({
            success: true,
            message: 'Borrowing request created successfully.',
            requestId: result.insertId
        });

    } catch (error) {
        await connection.rollback();

        console.error('Create borrowing request error:', error);

        res.status(500).json({
            success: false,
            message: 'Failed to create borrowing request.'
        });

    } finally {
        connection.release();
    }
};

const updateBorrowingStatus = async (req, res) => {
    const requestId = Number(req.params.id);
    const { request_status, remarks } = req.body;

    if (!Number.isInteger(requestId) || requestId <= 0) {
        return res.status(400).json({
            success: false,
            message: 'Invalid borrowing request ID.'
        });
    }

    if (!['Approved', 'Rejected'].includes(request_status)) {
        return res.status(400).json({
            success: false,
            message: 'Only Approved or Rejected status is allowed.'
        });
    }

    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        const [requests] = await connection.execute(`
            SELECT request_id, request_status, student_id
            FROM borrowing_requests
            WHERE request_id = ?
            FOR UPDATE
        `, [requestId]);

        if (requests.length === 0) {
            await connection.rollback();

            return res.status(404).json({
                success: false,
                message: 'Borrowing request not found.'
            });
        }

        if (requests[0].request_status !== 'Pending') {
            await connection.rollback();

            return res.status(409).json({
                success: false,
                message: 'Only pending requests can be approved or rejected.'
            });
        }

        // Admin accounts may not have a linked staff record.
        // In that case, approved_by remains NULL.
        const staffId = Number(req.user.staffId);
        const approvedBy = Number.isInteger(staffId) && staffId > 0
            ? staffId
            : null;

        const userId = Number(req.user.userId);

        if (!Number.isInteger(userId) || userId <= 0) {
            await connection.rollback();

            return res.status(401).json({
                success: false,
                message: 'Authenticated user ID is invalid.'
            });
        }

        await connection.execute(`
            UPDATE borrowing_requests
            SET
                request_status = ?,
                approved_by = ?,
                approved_by_user_id = ?,
                approved_at = CURRENT_TIMESTAMP,
                remarks = COALESCE(?, remarks)
            WHERE request_id = ?
        `, [
            request_status,
            approvedBy,
            userId,
            remarks?.trim() || null,
            requestId
        ]);

        // Create transaction notifications for the student and handler.
        const [studentAccounts] = await connection.execute(`
            SELECT user_id
            FROM user_accounts
            WHERE student_id = ?
              AND role = 'Student'
              AND is_active = 1
            LIMIT 1
        `, [requests[0].student_id]);

        const [handlerAccounts] = await connection.execute(`
            SELECT
                ua.username,
                ua.role,
                CONCAT(
                    COALESCE(s.first_name, ''),
                    CASE
                        WHEN s.last_name IS NOT NULL
                        THEN CONCAT(' ', s.last_name)
                        ELSE ''
                    END
                ) AS staff_name
            FROM user_accounts ua
            LEFT JOIN staff s
                ON ua.staff_id = s.staff_id
            WHERE ua.user_id = ?
            LIMIT 1
        `, [userId]);

        const handler = handlerAccounts[0];
        const handlerName = handler?.staff_name?.trim()
            || handler?.username
            || 'An authorized administrator';

        const requestReference = `REQ-${String(requestId).padStart(3, '0')}`;
        const decision = request_status.toLowerCase();
        const decisionRemarks = remarks?.trim()
            ? ` Remarks: ${remarks.trim()}`
            : '';

        if (studentAccounts.length > 0) {
            await connection.execute(`
                INSERT INTO notifications (
                    user_id,
                    title,
                    message,
                    notification_type,
                    reference_id,
                    is_read
                )
                VALUES (?, ?, ?, ?, ?, 0)
            `, [
                studentAccounts[0].user_id,
                `Request ${request_status}`,
                `Your borrowing request ${requestReference} was ${decision} by ${handlerName}.${decisionRemarks}`,
                request_status === 'Approved'
                    ? 'REQUEST_APPROVED'
                    : 'REQUEST_REJECTED',
                requestId
            ]);
        }

        await connection.execute(`
            INSERT INTO notifications (
                user_id,
                title,
                message,
                notification_type,
                reference_id,
                is_read
            )
            VALUES (?, ?, ?, ?, ?, 0)
        `, [
            userId,
            `Request ${request_status}`,
            `You ${decision} borrowing request ${requestReference} for the student.${decisionRemarks}`,
            request_status === 'Approved'
                ? 'REQUEST_APPROVED'
                : 'REQUEST_REJECTED',
            requestId
        ]);

        await connection.commit();

        res.json({
            success: true,
            message: `Borrowing request ${request_status.toLowerCase()} successfully.`
        });

    } catch (error) {
        await connection.rollback();

        console.error('Update borrowing status error:', error);

        res.status(500).json({
            success: false,
            message: 'Failed to update borrowing request.'
        });

    } finally {
        connection.release();
    }
};

module.exports = {
    getBorrowingRequests,
    getBorrowingOptions,
    createBorrowingRequest,
    updateBorrowingStatus
};
