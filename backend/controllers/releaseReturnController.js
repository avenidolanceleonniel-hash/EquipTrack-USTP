const { db } = require('../config/db');

const getReleaseReturnRecords = async (req, res) => {
    try {
        const [requests] = await db.execute(`
            SELECT
                br.request_id,
                br.request_status,
                br.requested_date,
                br.due_date,
                br.purpose,
                CONCAT(
                    s.first_name, ' ',
                    COALESCE(CONCAT(s.middle_name, ' '), ''),
                    s.last_name
                ) AS student_name,
                s.student_number,
                tl.released_at,
                tl.returned_at
            FROM borrowing_requests br
            INNER JOIN students s
                ON br.student_id = s.student_id
            LEFT JOIN time_logs tl
                ON br.request_id = tl.request_id
            WHERE br.request_status IN (
                'Approved',
                'Released',
                'Partially Returned'
            )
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
                bd.item_condition_before,
                bd.item_condition_after,
                e.equipment_name
            FROM borrowing_details bd
            INNER JOIN equipment e
                ON bd.equipment_id = e.equipment_id
            INNER JOIN borrowing_requests br
                ON bd.request_id = br.request_id
            WHERE br.request_status IN (
                'Approved',
                'Released',
                'Partially Returned'
            )
            ORDER BY bd.detail_id ASC
        `);

        const records = requests.map(request => ({
            ...request,
            items: details.filter(
                item => item.request_id === request.request_id
            )
        }));

        res.json({ success: true, records });

    } catch (error) {
        console.error('Get release and return records error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to load release and return records.'
        });
    }
};

const releaseEquipment = async (req, res) => {
    const requestId = Number(req.params.id);
    const { items } = req.body;

    if (!Number.isInteger(requestId) || requestId <= 0) {
        return res.status(400).json({
            success: false,
            message: 'Invalid borrowing request ID.'
        });
    }

    if (!Array.isArray(items) || items.length === 0) {
        return res.status(400).json({
            success: false,
            message: 'Please enter at least one equipment quantity.'
        });
    }

    const submittedIds = new Set();

    for (const item of items) {
        const detailId = Number(item.detail_id);
        const quantity = Number(item.quantity);

        if (
            !Number.isInteger(detailId) || detailId <= 0 ||
            !Number.isInteger(quantity) || quantity <= 0
        ) {
            return res.status(400).json({
                success: false,
                message: 'Please enter valid release quantities.'
            });
        }

        if (submittedIds.has(detailId)) {
            return res.status(400).json({
                success: false,
                message: 'Duplicate equipment entries are not allowed.'
            });
        }

        submittedIds.add(detailId);
    }

    const connection = await db.getConnection();

    try {
        await connection.execute("SET time_zone = '+08:00'");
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

        if (!['Approved', 'Released', 'Partially Returned'].includes(
            requests[0].request_status
        )) {
            await connection.rollback();
            return res.status(409).json({
                success: false,
                message: 'Only approved or partially released requests can be released.'
            });
        }

        const releasedItems = [];

        for (const item of items) {
            const detailId = Number(item.detail_id);
            const quantity = Number(item.quantity);

            const [details] = await connection.execute(`
                SELECT
                    bd.detail_id,
                    bd.equipment_id,
                    bd.quantity_requested,
                    bd.quantity_released,
                    e.equipment_name,
                    e.available_quantity,
                    e.equipment_status,
                    e.rental_rate
                FROM borrowing_details bd
                INNER JOIN equipment e
                    ON bd.equipment_id = e.equipment_id
                WHERE bd.detail_id = ?
                  AND bd.request_id = ?
                FOR UPDATE
            `, [detailId, requestId]);

            if (details.length === 0) {
                await connection.rollback();
                return res.status(404).json({
                    success: false,
                    message: 'An equipment item was not found in this request.'
                });
            }

            const detail = details[0];

            const remainingRequested =
                Number(detail.quantity_requested) -
                Number(detail.quantity_released);

            if (quantity > remainingRequested) {
                await connection.rollback();
                return res.status(400).json({
                    success: false,
                    message: `Release quantity for ${detail.equipment_name} exceeds the remaining requested quantity.`
                });
            }

            if (
                detail.equipment_status !== 'Available' ||
                quantity > Number(detail.available_quantity)
            ) {
                await connection.rollback();
                return res.status(400).json({
                    success: false,
                    message: `Not enough available ${detail.equipment_name} for release.`
                });
            }

            const rentalRate = Number(detail.rental_rate);

            if (!Number.isFinite(rentalRate) || rentalRate < 0) {
                await connection.rollback();
                return res.status(400).json({
                    success: false,
                    message: `Invalid rental rate for ${detail.equipment_name}.`
                });
            }

            await connection.execute(`
                UPDATE equipment
                SET available_quantity = available_quantity - ?
                WHERE equipment_id = ?
            `, [quantity, detail.equipment_id]);

            await connection.execute(`
                UPDATE borrowing_details
                SET
                    quantity_released = quantity_released + ?,
                    item_condition_before = ?
                WHERE detail_id = ?
            `, [
                quantity,
                item.condition_before?.trim() || 'Good',
                detailId
            ]);

            releasedItems.push({
                equipmentName: detail.equipment_name,
                quantity
            });

            // Save this release batch and preserve its rental rate.
            await connection.execute(`
                INSERT INTO rental_transactions (
                    detail_id,
                    quantity_released,
                    rental_rate_snapshot,
                    released_at
                )
                VALUES (?, ?, ?, NOW())
            `, [
                detailId,
                quantity,
                rentalRate.toFixed(2)
            ]);
        }

        const staffId = Number(req.user.staffId);
        const releasedBy = Number.isInteger(staffId) && staffId > 0
            ? staffId : null;

        const userId = Number(req.user.userId);
        const releasedByUserId = Number.isInteger(userId) && userId > 0
            ? userId : null;

        await connection.execute(`
            INSERT INTO time_logs (
                request_id,
                released_at,
                released_by,
                released_by_user_id
            )
            VALUES (?, NOW(), ?, ?)
            ON DUPLICATE KEY UPDATE
                released_at = COALESCE(released_at, NOW()),
                released_by = COALESCE(released_by, VALUES(released_by)),
                released_by_user_id = COALESCE(
                    released_by_user_id,
                    VALUES(released_by_user_id)
                )
        `, [requestId, releasedBy, releasedByUserId]);

        await connection.execute(`
            UPDATE borrowing_requests
            SET request_status = 'Released'
            WHERE request_id = ?
        `, [requestId]);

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
        `, [releasedByUserId]);

        const handlerName = handlerAccounts[0]?.staff_name?.trim()
            || handlerAccounts[0]?.username
            || 'An authorized administrator';

        const requestReference = `REQ-${String(requestId).padStart(3, '0')}`;

        const equipmentSummary = releasedItems
            .map(item => `${item.equipmentName} (${item.quantity} unit(s))`)
            .join(', ');

        const studentMessage =
            `Equipment under borrowing request ${requestReference} has been released by ${handlerName}. Items: ${equipmentSummary}.`;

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
                'Equipment Released',
                studentMessage,
                'EQUIPMENT_RELEASED',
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
            releasedByUserId,
            'Equipment Release Recorded',
            `You released equipment under request ${requestReference}. Items: ${equipmentSummary}.`,
            'EQUIPMENT_RELEASED',
            requestId
        ]);

        await connection.commit();

        res.json({
            success: true,
            message: 'Equipment released successfully. Rental rate snapshots saved.'
        });

    } catch (error) {
        await connection.rollback();
        console.error('Release equipment error:', error);

        res.status(500).json({
            success: false,
            message: 'Failed to release equipment.'
        });

    } finally {
        connection.release();
    }
};

const returnEquipment = async (req, res) => {
    const requestId = Number(req.params.id);
    const { items, remarks } = req.body;

    if (!Number.isInteger(requestId) || requestId <= 0) {
        return res.status(400).json({
            success: false,
            message: 'Invalid borrowing request ID.'
        });
    }

    if (!Array.isArray(items) || items.length === 0) {
        return res.status(400).json({
            success: false,
            message: 'Please enter at least one return quantity.'
        });
    }

    const submittedIds = new Set();

    for (const item of items) {
        const detailId = Number(item.detail_id);
        const quantity = Number(item.quantity);
        const damaged = Number(item.damaged_quantity || 0);

        if (
            !Number.isInteger(detailId) || detailId <= 0 ||
            !Number.isInteger(quantity) || quantity <= 0 ||
            !Number.isInteger(damaged) ||
            damaged < 0 || damaged > quantity
        ) {
            return res.status(400).json({
                success: false,
                message: 'Please enter valid returned and damaged quantities.'
            });
        }

        if (submittedIds.has(detailId)) {
            return res.status(400).json({
                success: false,
                message: 'Duplicate equipment entries are not allowed.'
            });
        }

        submittedIds.add(detailId);
    }

    const connection = await db.getConnection();

    try {
        await connection.execute("SET time_zone = '+08:00'");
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

        if (!['Released', 'Partially Returned'].includes(
            requests[0].request_status
        )) {
            await connection.rollback();
            return res.status(409).json({
                success: false,
                message: 'This request is not ready for equipment return.'
            });
        }

        const returnedItems = [];

        for (const item of items) {
            const detailId = Number(item.detail_id);
            const quantity = Number(item.quantity);
            const damaged = Number(item.damaged_quantity || 0);
            const goodQuantity = quantity - damaged;

            const [details] = await connection.execute(`
                SELECT
                    bd.detail_id,
                    bd.equipment_id,
                    bd.quantity_released,
                    bd.quantity_returned,
                    e.equipment_name
                FROM borrowing_details bd
                INNER JOIN equipment e
                    ON bd.equipment_id = e.equipment_id
                WHERE bd.detail_id = ?
                  AND bd.request_id = ?
                FOR UPDATE
            `, [detailId, requestId]);

            if (details.length === 0) {
                await connection.rollback();
                return res.status(404).json({
                    success: false,
                    message: 'An equipment item was not found in this request.'
                });
            }

            const detail = details[0];

            const remainingToReturn =
                Number(detail.quantity_released) -
                Number(detail.quantity_returned);

            if (quantity > remainingToReturn) {
                await connection.rollback();
                return res.status(400).json({
                    success: false,
                    message: `Return quantity for ${detail.equipment_name} exceeds the outstanding released quantity.`
                });
            }

            // Lock the release batches and calculate their outstanding quantities.
            const [rentalTransactions] = await connection.execute(`
                SELECT
                    rt.rental_transaction_id,
                    rt.quantity_released,
                    rt.rental_rate_snapshot,
                    rt.released_at,
                    rt.quantity_released - COALESCE(
                        (
                            SELECT SUM(rr.quantity_returned)
                            FROM rental_returns rr
                            WHERE rr.rental_transaction_id =
                                rt.rental_transaction_id
                        ),
                        0
                    ) AS remaining_quantity
                FROM rental_transactions rt
                WHERE rt.detail_id = ?
                ORDER BY rt.released_at ASC,
                         rt.rental_transaction_id ASC
                FOR UPDATE
            `, [detailId]);

            let quantityLeftToAllocate = quantity;

            for (const transaction of rentalTransactions) {
                if (quantityLeftToAllocate <= 0) {
                    break;
                }

                const remainingBatchQuantity =
                    Number(transaction.remaining_quantity);

                if (remainingBatchQuantity <= 0) {
                    continue;
                }

                const allocatedQuantity = Math.min(
                    quantityLeftToAllocate,
                    remainingBatchQuantity
                );

                // Both release and return dates are included.
                const [dayRows] = await connection.execute(`
                    SELECT GREATEST(
                        DATEDIFF(DATE(NOW()), DATE(?)) + 1,
                        1
                    ) AS rental_days
                `, [transaction.released_at]);

                const rentalDays = Number(dayRows[0].rental_days);
                const rate = Number(transaction.rental_rate_snapshot);

                const rentalFee = Number(
                    (rate * allocatedQuantity * rentalDays).toFixed(2)
                );

                if (
                    !Number.isInteger(rentalDays) ||
                    rentalDays < 1 ||
                    !Number.isFinite(rate) ||
                    rate < 0 ||
                    !Number.isFinite(rentalFee)
                ) {
                    throw new Error('Invalid rental calculation.');
                }

                await connection.execute(`
                    INSERT INTO rental_returns (
                        rental_transaction_id,
                        quantity_returned,
                        returned_at,
                        rental_days,
                        rental_fee
                    )
                    VALUES (?, ?, NOW(), ?, ?)
                `, [
                    transaction.rental_transaction_id,
                    allocatedQuantity,
                    rentalDays,
                    rentalFee.toFixed(2)
                ]);

                quantityLeftToAllocate -= allocatedQuantity;
            }

            if (quantityLeftToAllocate > 0) {
                throw new Error(
                    `Rental release history is incomplete for ${detail.equipment_name}. Return was not recorded.`
                );
            }

            const conditionAfter = damaged === 0
                ? 'Good'
                : goodQuantity === 0
                    ? 'Damaged'
                    : 'Mixed';

            returnedItems.push({
                equipmentName: detail.equipment_name,
                quantity,
                goodQuantity,
                damaged
            });

            await connection.execute(`
                UPDATE borrowing_details
                SET
                    quantity_returned = quantity_returned + ?,
                    item_condition_after = ?
                WHERE detail_id = ?
            `, [quantity, conditionAfter, detailId]);

            if (goodQuantity > 0) {
                await connection.execute(`
                    UPDATE equipment
                    SET available_quantity = available_quantity + ?
                    WHERE equipment_id = ?
                `, [goodQuantity, detail.equipment_id]);
            }

            if (damaged > 0) {
                await connection.execute(`
                    INSERT INTO maintenance (
                        equipment_id,
                        quantity_affected,
                        maintenance_description,
                        maintenance_date,
                        maintenance_status,
                        remarks,
                        created_by_user_id
                    )
                    VALUES (?, ?, ?, CURDATE(), 'Pending', ?, ?)
                `, [
                    detail.equipment_id,
                    damaged,
                    `Returned damaged under borrowing request REQ-${String(requestId).padStart(3, '0')}.`,
                    remarks?.trim() || 'Equipment returned in damaged condition.',
                    Number(req.user.userId)
                ]);
            }
        }

        const [allDetails] = await connection.execute(`
            SELECT
                quantity_requested,
                quantity_released,
                quantity_returned
            FROM borrowing_details
            WHERE request_id = ?
            FOR UPDATE
        `, [requestId]);

        const fullyReturned = allDetails.length > 0 &&
            allDetails.every(detail =>
                Number(detail.quantity_released) ===
                    Number(detail.quantity_requested) &&
                Number(detail.quantity_returned) ===
                    Number(detail.quantity_released)
            );

        const newStatus = fullyReturned
            ? 'Returned'
            : 'Partially Returned';

        const staffId = Number(req.user.staffId);
        const receivedBy = Number.isInteger(staffId) && staffId > 0
            ? staffId : null;

        const userId = Number(req.user.userId);
        const receivedByUserId = Number.isInteger(userId) && userId > 0
            ? userId : null;

        await connection.execute(`
            INSERT INTO time_logs (
                request_id,
                returned_at,
                received_by,
                received_by_user_id,
                staff_remarks
            )
            VALUES (?, IF(?, NOW(), NULL), ?, ?, ?)
            ON DUPLICATE KEY UPDATE
                returned_at = IF(?, NOW(), returned_at),
                received_by = COALESCE(VALUES(received_by), received_by),
                received_by_user_id = COALESCE(
                    VALUES(received_by_user_id),
                    received_by_user_id
                ),
                staff_remarks = COALESCE(
                    VALUES(staff_remarks),
                    staff_remarks
                )
        `, [
            requestId,
            fullyReturned,
            receivedBy,
            receivedByUserId,
            remarks?.trim() || null,
            fullyReturned
        ]);

        await connection.execute(`
            UPDATE borrowing_requests
            SET request_status = ?
            WHERE request_id = ?
        `, [newStatus, requestId]);

                // Automatically generate a finalized rental invoice.
        // This runs only after every requested item has been returned.
        if (fullyReturned) {
            const [rentalTotals] = await connection.execute(`
                SELECT COALESCE(SUM(rr.rental_fee), 0) AS total_fee
                FROM borrowing_details bd
                INNER JOIN rental_transactions rt
                    ON rt.detail_id = bd.detail_id
                INNER JOIN rental_returns rr
                    ON rr.rental_transaction_id = rt.rental_transaction_id
                WHERE bd.request_id = ?
            `, [requestId]);

            const invoiceAmount = Number(rentalTotals[0].total_fee);

            if (invoiceAmount > 0) {
                const [existingInvoices] = await connection.execute(`
                    SELECT payment_id
                    FROM payments
                    WHERE request_id = ?
                      AND payment_type = 'Invoice'
                    LIMIT 1
                    FOR UPDATE
                `, [requestId]);

                if (existingInvoices.length === 0) {
                    await connection.execute(`
                        INSERT INTO payments (
                            request_id,
                            payment_type,
                            amount,
                            payment_method,
                            payment_status,
                            reference_number,
                            payment_date,
                            recorded_by,
                            remarks
                        )
                        VALUES (?, 'Invoice', ?, 'Other', 'Unpaid', NULL, NULL, ?, ?)
                    `, [
                        requestId,
                        invoiceAmount.toFixed(2),
                        receivedBy,
                        'Automatically generated finalized rental invoice.'
                    ]);
                }
            }
        }

        // Notify the student and handler about this return transaction.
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
        `, [receivedByUserId]);

        const handlerName = handlerAccounts[0]?.staff_name?.trim()
            || handlerAccounts[0]?.username
            || 'An authorized administrator';

        const requestReference = `REQ-${String(requestId).padStart(3, '0')}`;

        const returnSummary = returnedItems.map(item => {
            return `${item.equipmentName}: ${item.quantity} returned (${item.goodQuantity} good, ${item.damaged} damaged)`;
        }).join('; ');

        const returnStatusText = fullyReturned
            ? 'All released equipment has now been returned.'
            : 'This is a partial equipment return.';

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
                fullyReturned
                    ? 'Equipment Returned'
                    : 'Partial Equipment Return',
                `${returnStatusText} Request ${requestReference} was processed by ${handlerName}. Items: ${returnSummary}.${remarks?.trim() ? ` Remarks: ${remarks.trim()}` : ''}`,
                'EQUIPMENT_RETURNED',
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
            receivedByUserId,
            fullyReturned
                ? 'Equipment Return Completed'
                : 'Equipment Partial Return Recorded',
            `You received equipment under request ${requestReference}. Items: ${returnSummary}. New request status: ${newStatus}.`,
            'EQUIPMENT_RETURNED',
            requestId
        ]);

        await connection.commit();

        res.json({
            success: true,
            message: fullyReturned
                ? 'All equipment returned successfully. Rental fees have been finalized.'
                : 'Equipment return recorded and rental fees calculated.',
            requestStatus: newStatus
        });

    } catch (error) {
        await connection.rollback();
        console.error('Return equipment error:', error);

        res.status(500).json({
            success: false,
            message: error.message.includes('Rental release history')
                ? error.message
                : 'Failed to record equipment return.'
        });

    } finally {
        connection.release();
    }
};

module.exports = {
    getReleaseReturnRecords,
    releaseEquipment,
    returnEquipment
};

