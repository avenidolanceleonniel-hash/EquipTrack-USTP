const { db } = require('../config/db');

const getStudentEquipment = async (req, res) => {
    try {
        const [equipment] = await db.execute(`
            SELECT
                e.equipment_id,
                e.equipment_name,
                e.description,
                e.image_url,
                e.total_quantity,
                e.available_quantity,
                e.equipment_status,
                e.rental_rate,
                c.category_name
            FROM equipment e
            INNER JOIN categories c
                ON e.category_id = c.category_id
            WHERE e.is_archived = 0
        `);

        res.json({ success: true, equipment });
    } catch (error) {
        console.error('Get student equipment error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to load equipment.'
        });
    }
};

const getStudentEquipmentById = async (req, res) => {
    try {
        const equipmentId = Number(req.params.id);

        if (!Number.isInteger(equipmentId) || equipmentId <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Invalid equipment ID.'
            });
        }

        const [rows] = await db.execute(`
            SELECT
                e.equipment_id,
                e.equipment_name,
                e.description,
                e.image_url,
                e.total_quantity,
                e.available_quantity,
                e.equipment_status,
                e.rental_rate,
                c.category_name
            FROM equipment e
            INNER JOIN categories c
                ON e.category_id = c.category_id
            WHERE e.equipment_id = ?
              AND e.is_archived = 0
            LIMIT 1
        `, [equipmentId]);

        if (!rows.length) {
            return res.status(404).json({
                success: false,
                message: 'Equipment not found.'
            });
        }

        return res.json({
            success: true,
            equipment: rows[0]
        });
    } catch (error) {
        console.error('Get student equipment details error:', error);
        return res.status(500).json({
            success: false,
            message: 'Failed to load equipment details.'
        });
    }
};
const getMyBorrowingRequests = async (req, res) => {
    try {
        const studentId = Number(req.user.studentId);

        if (!Number.isInteger(studentId) || studentId <= 0) {
            return res.status(403).json({
                success: false,
                message: 'Your account is not linked to a student record.'
            });
        }

        const [requests] = await db.execute(`
            SELECT
                br.request_id,
                br.purpose,
                br.requested_date,
                br.due_date,
                br.request_status,
                br.remarks,
                br.created_at,
                br.approved_at,

                CASE
                    WHEN reviewer_user.role = 'Admin'
                        THEN CONCAT(
                            'Administrator (',
                            reviewer_user.username,
                            ')'
                        )
                    WHEN approver_staff.staff_id IS NOT NULL
                        THEN CONCAT(
                            approver_staff.first_name,
                            ' ',
                            approver_staff.last_name
                        )
                    ELSE reviewer_user.username
                END AS reviewed_by_name,

                tl.released_at,
                tl.returned_at,
                tl.staff_remarks,

                COALESCE(
                    NULLIF(TRIM(CONCAT(
                        COALESCE(release_staff.first_name, ''),
                        ' ',
                        COALESCE(release_staff.last_name, '')
                    )), ''),
                    release_user.username
                ) AS released_by_name,

                COALESCE(
                    NULLIF(TRIM(CONCAT(
                        COALESCE(receive_staff.first_name, ''),
                        ' ',
                        COALESCE(receive_staff.last_name, '')
                    )), ''),
                    receive_user.username
                ) AS received_by_name

            FROM borrowing_requests br

            LEFT JOIN user_accounts reviewer_user
                ON br.approved_by_user_id = reviewer_user.user_id

            LEFT JOIN staff approver_staff
                ON reviewer_user.staff_id = approver_staff.staff_id

            LEFT JOIN time_logs tl
                ON br.request_id = tl.request_id

            LEFT JOIN staff release_staff
                ON tl.released_by = release_staff.staff_id

            LEFT JOIN user_accounts release_user
                ON tl.released_by_user_id = release_user.user_id

            LEFT JOIN staff receive_staff
                ON tl.received_by = receive_staff.staff_id

            LEFT JOIN user_accounts receive_user
                ON tl.received_by_user_id = receive_user.user_id

            WHERE br.student_id = ?
            ORDER BY br.request_id DESC
        `, [studentId]);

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
            INNER JOIN borrowing_requests br
                ON br.request_id = bd.request_id
            INNER JOIN equipment e
                ON e.equipment_id = bd.equipment_id
            WHERE br.student_id = ?
            ORDER BY bd.detail_id ASC
        `, [studentId]);

        const records = requests.map(request => ({
            ...request,
            items: details.filter(
                item => item.request_id === request.request_id
            )
        }));

        res.json({ success: true, requests: records });

    } catch (error) {
        console.error('Get student borrowing requests error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to load your borrowing requests.'
        });
    }
};

const createMyBorrowingRequest = async (req, res) => {
    const studentId = Number(req.user.studentId);

    if (!Number.isInteger(studentId) || studentId <= 0) {
        return res.status(403).json({
            success: false,
            message: 'Your account is not linked to a student record.'
        });
    }

    const {
        purpose,
        requested_date,
        due_date,
        remarks,
        items
    } = req.body;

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
                message: 'Please provide valid equipment and quantities.'
            });
        }

        if (equipmentIds.has(equipmentId)) {
            return res.status(400).json({
                success: false,
                message: 'Each equipment item can only be selected once.'
            });
        }

        equipmentIds.add(equipmentId);
        requestedItems.push({ equipmentId, quantity });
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
                message: 'Your student record could not be found.'
            });
        }

        for (const item of requestedItems) {
            const [equipmentRows] = await connection.execute(`
                SELECT equipment_id, equipment_name,
                       available_quantity, equipment_status
                FROM equipment
                WHERE equipment_id = ?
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
                item.quantity > Number(equipment.available_quantity)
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
            typeof purpose === 'string' ? purpose.trim() || null : null,
            requested_date,
            due_date,
            typeof remarks === 'string' ? remarks.trim() || null : null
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


        const requestReference = `REQ-${String(result.insertId).padStart(3, "0")}`;
        const requestMessage = `Student ID ${studentId} submitted borrowing request ${requestReference}. Please review the pending request.`;

        const [recipients] = await connection.execute(
            "SELECT user_id, role FROM user_accounts WHERE role IN ('Admin', 'Staff') AND is_active = 1 ORDER BY CASE WHEN role = 'Admin' THEN 0 ELSE 1 END, user_id ASC"
        );

        let adminNotificationCreated = false;

        for (const recipient of recipients) {
            if (recipient.role === "Admin") {
                if (adminNotificationCreated) continue;
                adminNotificationCreated = true;
            }

            await connection.execute(
                "INSERT INTO notifications (user_id, title, message, notification_type, reference_id, is_read) VALUES (?, 'New Borrowing Request', ?, 'REQUEST_SUBMITTED', ?, 0)",
                [recipient.user_id, requestMessage, result.insertId]
            );
        }

        await connection.commit();

        res.status(201).json({
            success: true,
            message: 'Your borrowing request has been submitted.',
            requestId: result.insertId
        });

    } catch (error) {
        await connection.rollback();

        console.error('Create student borrowing request error:', error);

        res.status(500).json({
            success: false,
            message: 'Failed to submit your borrowing request.'
        });

    } finally {
        connection.release();
    }
};


const getMyPayments = async (req, res) => {
    try {
        const studentId = Number(req.user.studentId);

        if (!Number.isInteger(studentId) || studentId <= 0) {
            return res.status(403).json({
                success: false,
                message: 'Your account is not linked to a student record.'
            });
        }

        const [invoices] = await db.execute(`
            SELECT
                inv.payment_id AS invoice_id,
                inv.request_id,
                inv.amount AS invoice_amount,
                inv.payment_status AS invoice_status,
                br.request_status,
                br.due_date,
                COALESCE((
                    SELECT SUM(inst.amount)
                    FROM payments inst
                    WHERE inst.request_id = inv.request_id
                      AND inst.payment_type = 'Installment'
                      AND inst.payment_status = 'Paid'
                ), 0) AS total_paid,
                GREATEST(
                    inv.amount - COALESCE((
                        SELECT SUM(inst.amount)
                        FROM payments inst
                        WHERE inst.request_id = inv.request_id
                          AND inst.payment_type = 'Installment'
                          AND inst.payment_status = 'Paid'
                    ), 0),
                    0
                ) AS remaining_balance
            FROM payments inv
            INNER JOIN borrowing_requests br
                ON br.request_id = inv.request_id
            WHERE inv.payment_type = 'Invoice'
              AND br.student_id = ?
            ORDER BY inv.payment_id DESC
        `, [studentId]);

        const [history] = await db.execute(`
            SELECT
                p.payment_id,
                p.request_id,
                p.amount,
                p.payment_method,
                p.payment_status,
                p.reference_number,
                p.payment_date,
                p.remarks
            FROM payments p
            INNER JOIN borrowing_requests br
                ON br.request_id = p.request_id
            WHERE p.payment_type = 'Installment'
              AND br.student_id = ?
            ORDER BY p.payment_date DESC, p.payment_id DESC
        `, [studentId]);

        return res.json({
            success: true,
            invoices,
            history
        });

    } catch (error) {
        console.error('Get student payments error:', error);

        return res.status(500).json({
            success: false,
            message: 'Unable to load your payment records.'
        });
    }
};
module.exports = {
    getStudentEquipment,
    getStudentEquipmentById,
    getMyBorrowingRequests,
    createMyBorrowingRequest,
    getMyPayments
};
