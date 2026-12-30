const { db } = require('../config/db');

const paymentMethods = ['Cash', 'GCash', 'Bank Transfer', 'Other'];
const editableStatuses = ['Pending', 'Received'];

const getPayments = async (req, res) => {
    try {
        const [records] = await db.execute(`
            SELECT
                p.payment_id,
                p.request_id,
                p.payment_type,
                p.amount,
                p.payment_method,
                p.payment_status,
                p.reference_number,
                p.payment_date,
                p.recorded_by,
                p.remarks,
                CONCAT(s.first_name, ' ',
                    COALESCE(CONCAT(s.middle_name, ' '), ''),
                    s.last_name) AS student_name,
                s.student_number,
                CONCAT(st.first_name, ' ', st.last_name)
                    AS recorded_by_name,
                inv.amount AS invoice_amount,
                COALESCE(paid.total_paid, 0) AS total_paid,
                CASE
                    WHEN inv.payment_id IS NOT NULL
                    THEN GREATEST(
                        inv.amount - COALESCE(paid.total_paid, 0), 0
                    )
                    ELSE NULL
                END AS remaining_balance
            FROM payments p
            INNER JOIN borrowing_requests br
                ON p.request_id = br.request_id
            INNER JOIN students s
                ON br.student_id = s.student_id
            LEFT JOIN staff st
                ON p.recorded_by = st.staff_id
            LEFT JOIN payments inv
                ON inv.request_id = p.request_id
                AND inv.payment_type = 'Invoice'
            LEFT JOIN (
                SELECT
                    request_id,
                    SUM(amount) AS total_paid
                FROM payments
                WHERE payment_type = 'Installment'
                  AND payment_status = 'Received'
                GROUP BY request_id
            ) paid ON paid.request_id = p.request_id
            ORDER BY p.payment_id DESC
        `);

        res.json({ success: true, records });
    } catch (error) {
        console.error('Get payments error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to load payment records.'
        });
    }
};

const getPaymentOptions = async (req, res) => {
    try {
        const [requests] = await db.execute(`
            SELECT
                br.request_id,
                br.request_status,
                s.student_id,
                s.student_number,
                CONCAT(s.first_name, ' ',
                    COALESCE(CONCAT(s.middle_name, ' '), ''),
                    s.last_name) AS student_name,
                inv.amount AS invoice_amount,
                COALESCE(paid.total_paid, 0) AS total_paid,
                GREATEST(
                    inv.amount - COALESCE(paid.total_paid, 0), 0
                ) AS remaining_balance
            FROM borrowing_requests br
            INNER JOIN students s
                ON br.student_id = s.student_id
            INNER JOIN payments inv
                ON inv.request_id = br.request_id
                AND inv.payment_type = 'Invoice'
            LEFT JOIN (
                SELECT
                    request_id,
                    SUM(amount) AS total_paid
                FROM payments
                WHERE payment_type = 'Installment'
                  AND payment_status = 'Received'
                GROUP BY request_id
            ) paid ON paid.request_id = br.request_id
            WHERE br.request_status = 'Returned'
              AND inv.amount > COALESCE(paid.total_paid, 0)
            ORDER BY br.request_id DESC
        `);

        res.json({ success: true, requests });
    } catch (error) {
        console.error('Get payment options error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to load invoice options.'
        });
    }
};

const validatePayment = body => {
    const requestId = Number(body.requestId);
    const amount = Number(body.amount);

    if (!Number.isInteger(requestId) || requestId <= 0) {
        return { error: 'Please select a valid invoiced request.' };
    }

    if (!Number.isFinite(amount) || amount <= 0) {
        return { error: 'Payment amount must be greater than zero.' };
    }

    if (!paymentMethods.includes(body.paymentMethod)) {
        return { error: 'Please select a valid payment method.' };
    }

    if (!editableStatuses.includes(body.paymentStatus)) {
        return { error: 'Installments can only be Pending or Received.' };
    }

    return { requestId, amount };
};

const refreshInvoiceStatus = async (connection, requestId) => {
    const [invoices] = await connection.execute(`
        SELECT payment_id, amount
        FROM payments
        WHERE request_id = ?
          AND payment_type = 'Invoice'
        FOR UPDATE
    `, [requestId]);

    if (!invoices.length) return;

    const invoice = invoices[0];

    const [paidRows] = await connection.execute(`
        SELECT COALESCE(SUM(amount), 0) AS total_paid
        FROM payments
        WHERE request_id = ?
          AND payment_type = 'Installment'
          AND payment_status = 'Received'
    `, [requestId]);

    const totalPaid = Number(paidRows[0].total_paid);
    const invoiceAmount = Number(invoice.amount);

    const status = totalPaid >= invoiceAmount
        ? 'Paid'
        : totalPaid > 0
            ? 'Partially Paid'
            : 'Unpaid';

    await connection.execute(`
        UPDATE payments
        SET payment_status = ?
        WHERE payment_id = ?
    `, [status, invoice.payment_id]);
};

const createPayment = async (req, res) => {
    const validation = validatePayment({ ...req.body, paymentStatus: 'Received' });

    if (validation.error) {
        return res.status(400).json({
            success: false,
            message: validation.error
        });
    }

    const {
        requestId,
        amount
    } = validation;

    const {
        paymentMethod,
        referenceNumber,
        paymentDate,
        remarks
    } = req.body;

    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        const [requests] = await connection.execute(`
            SELECT request_id, request_status
            FROM borrowing_requests
            WHERE request_id = ?
            FOR UPDATE
        `, [requestId]);

        if (!requests.length) {
            await connection.rollback();
            return res.status(404).json({
                success: false,
                message: 'Borrowing request not found.'
            });
        }

        if (requests[0].request_status !== 'Returned') {
            await connection.rollback();
            return res.status(409).json({
                success: false,
                message: 'Payments are allowed only after all equipment has been returned.'
            });
        }

        const [invoices] = await connection.execute(`
            SELECT payment_id, amount
            FROM payments
            WHERE request_id = ?
              AND payment_type = 'Invoice'
            FOR UPDATE
        `, [requestId]);

        if (!invoices.length) {
            await connection.rollback();
            return res.status(409).json({
                success: false,
                message: 'No finalized rental invoice exists for this request.'
            });
        }

        const [paidRows] = await connection.execute(`
            SELECT COALESCE(SUM(amount), 0) AS total_paid
            FROM payments
            WHERE request_id = ?
              AND payment_type = 'Installment'
              AND payment_status = 'Received'
        `, [requestId]);

        const invoiceAmount = Number(invoices[0].amount);
        const totalPaid = Number(paidRows[0].total_paid);
        const remaining = Math.max(invoiceAmount - totalPaid, 0);

        if (amount > remaining + 0.000001) {
            await connection.rollback();
            return res.status(400).json({
                success: false,
                message: `Payment exceeds the remaining balance of ?${remaining.toFixed(2)}.`
            });
        }

        const staffId = Number(req.user.staffId);
        const recordedBy = Number.isInteger(staffId) && staffId > 0
            ? staffId
            : null;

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
            VALUES (?, 'Installment', ?, ?, 'Received', ?, ?, ?, ?)
        `, [
            requestId,
            amount.toFixed(2),
            paymentMethod,
            referenceNumber?.trim() || null,
            paymentDate || null,
            recordedBy,
            remarks?.trim() || null
        ]);

        await refreshInvoiceStatus(connection, requestId);
        await connection.commit();

        res.status(201).json({
            success: true,
            message: 'Installment recorded successfully.'
        });
    } catch (error) {
        await connection.rollback();
        console.error('Create installment error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to record installment.'
        });
    } finally {
        connection.release();
    }
};

const updatePayment = async (req, res) => {
    const paymentId = Number(req.params.id);
    const role = req.user?.role;

    if (!Number.isInteger(paymentId) || paymentId <= 0) {
        return res.status(400).json({
            success: false,
            message: 'Invalid payment ID.'
        });
    }

    const connection = await db.getConnection();
    let transactionStarted = false;

    try {
        await connection.beginTransaction();
        transactionStarted = true;

        const [rows] = await connection.execute(`
            SELECT payment_id, request_id, payment_type, amount
            FROM payments
            WHERE payment_id = ?
            FOR UPDATE
        `, [paymentId]);

        if (!rows.length) {
            await connection.rollback();
            return res.status(404).json({
                success: false,
                message: 'Payment record not found.'
            });
        }

        const existing = rows[0];

        if (role !== 'Admin') {
            await connection.rollback();
            return res.status(403).json({
                success: false,
                message: 'Staff can view payment history and record new installments, but only Admin can edit existing payment records.'
            });
        }
        const requestId = Number(req.body.requestId);
        const amount = Number(req.body.amount);
        const paymentType = existing.payment_type;

        if (!Number.isInteger(requestId) ||
            requestId !== Number(existing.request_id)) {
            await connection.rollback();
            return res.status(400).json({
                success: false,
                message: 'A payment record cannot be transferred to another request.'
            });
        }

        if (!Number.isFinite(amount) || amount <= 0) {
            await connection.rollback();
            return res.status(400).json({
                success: false,
                message: 'Amount must be greater than zero.'
            });
        }

        if (paymentType === 'Installment') {
            const validation = validatePayment(req.body);

            if (validation.error) {
                await connection.rollback();
                return res.status(400).json({
                    success: false,
                    message: validation.error
                });
            }

            const {
                paymentMethod,
                paymentStatus,
                referenceNumber,
                paymentDate,
                remarks
            } = req.body;

            const [requests] = await connection.execute(`
                SELECT request_status
                FROM borrowing_requests
                WHERE request_id = ?
                FOR UPDATE
            `, [requestId]);

            if (!requests.length || requests[0].request_status !== 'Returned') {
                await connection.rollback();
                return res.status(409).json({
                    success: false,
                    message: 'The borrowing request is not finalized.'
                });
            }

            const [invoices] = await connection.execute(`
                SELECT payment_id, amount
                FROM payments
                WHERE request_id = ?
                  AND payment_type = 'Invoice'
                FOR UPDATE
            `, [requestId]);

            if (!invoices.length) {
                await connection.rollback();
                return res.status(409).json({
                    success: false,
                    message: 'The rental invoice was not found.'
                });
            }

            const [paidRows] = await connection.execute(`
                SELECT COALESCE(SUM(amount), 0) AS total_paid
                FROM payments
                WHERE request_id = ?
                  AND payment_type = 'Installment'
                  AND payment_status = 'Received'
                  AND payment_id <> ?
            `, [requestId, paymentId]);

            const otherPaid = Number(paidRows[0].total_paid);
            const amountToCount = paymentStatus === 'Received' ? amount : 0;
            const invoiceAmount = Number(invoices[0].amount);

            if (otherPaid + amountToCount > invoiceAmount + 0.000001) {
                await connection.rollback();
                return res.status(400).json({
                    success: false,
                    message: `This change exceeds the remaining invoice balance of ?${Math.max(invoiceAmount - otherPaid, 0).toFixed(2)}.`
                });
            }

            await connection.execute(`
                UPDATE payments
                SET amount = ?,
                    payment_method = ?,
                    payment_status = ?,
                    reference_number = ?,
                    payment_date = ?,
                    remarks = ?
                WHERE payment_id = ?
            `, [
                amount.toFixed(2),
                paymentMethod,
                paymentStatus,
                req.body.referenceNumber?.trim() || null,
                req.body.paymentDate || null,
                req.body.remarks?.trim() || null,
                paymentId
            ]);

            await refreshInvoiceStatus(connection, requestId);

        } else if (paymentType === 'Invoice') {
            if (role !== 'Admin') {
                await connection.rollback();
                return res.status(403).json({
                    success: false,
                    message: 'Only Admin can edit invoice records.'
                });
            }

            const [paidRows] = await connection.execute(`
                SELECT COALESCE(SUM(amount), 0) AS total_paid
                FROM payments
                WHERE request_id = ?
                  AND payment_type = 'Installment'
                  AND payment_status = 'Received'
            `, [requestId]);

            const totalPaid = Number(paidRows[0].total_paid);

            if (amount + 0.000001 < totalPaid) {
                await connection.rollback();
                return res.status(400).json({
                    success: false,
                    message: `Invoice amount cannot be lower than the already paid amount of ?${totalPaid.toFixed(2)}.`
                });
            }

            await connection.execute(`
                UPDATE payments
                SET amount = ?,
                    remarks = ?
                WHERE payment_id = ?
                  AND payment_type = 'Invoice'
            `, [
                amount.toFixed(2),
                req.body.remarks?.trim() || null,
                paymentId
            ]);

            await refreshInvoiceStatus(connection, requestId);

        } else if (paymentType === 'Legacy') {
            if (role !== 'Admin') {
                await connection.rollback();
                return res.status(403).json({
                    success: false,
                    message: 'Only Admin can edit legacy payment records.'
                });
            }

            const allowedStatuses = [
                'Pending',
                'Paid',
                'Partially Paid',
                'Unpaid',
                'Refunded'
            ];

            if (!paymentMethods.includes(req.body.paymentMethod) ||
                !allowedStatuses.includes(req.body.paymentStatus)) {
                await connection.rollback();
                return res.status(400).json({
                    success: false,
                    message: 'Invalid legacy payment method or status.'
                });
            }

            await connection.execute(`
                UPDATE payments
                SET amount = ?,
                    payment_method = ?,
                    payment_status = ?,
                    reference_number = ?,
                    payment_date = ?,
                    remarks = ?
                WHERE payment_id = ?
                  AND payment_type = 'Legacy'
            `, [
                amount.toFixed(2),
                req.body.paymentMethod,
                req.body.paymentStatus,
                req.body.referenceNumber?.trim() || null,
                req.body.paymentDate || null,
                req.body.remarks?.trim() || null,
                paymentId
            ]);

        } else {
            await connection.rollback();
            return res.status(400).json({
                success: false,
                message: 'Unsupported payment type.'
            });
        }

        await connection.commit();

        res.json({
            success: true,
            message: `${paymentType} payment updated successfully.`
        });

    } catch (error) {
        if (transactionStarted) {
            await connection.rollback();
        }

        console.error('Update payment error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to update payment record.'
        });
    } finally {
        connection.release();
    }
};

const deletePayment = async (req, res) => {
    const paymentId = Number(req.params.id);
    const role = req.user?.role;

    if (!Number.isInteger(paymentId) || paymentId <= 0) {
        return res.status(400).json({
            success: false,
            message: 'Invalid payment ID.'
        });
    }

    const connection = await db.getConnection();
    let transactionStarted = false;

    try {
        await connection.beginTransaction();
        transactionStarted = true;

        const [rows] = await connection.execute(`
            SELECT payment_id, request_id, payment_type
            FROM payments
            WHERE payment_id = ?
            FOR UPDATE
        `, [paymentId]);

        if (!rows.length) {
            await connection.rollback();
            return res.status(404).json({
                success: false,
                message: 'Payment record not found.'
            });
        }

        const record = rows[0];
        const paymentType = record.payment_type;
        const requestId = Number(record.request_id);

        if (role !== 'Admin') {
            await connection.rollback();
            return res.status(403).json({
                success: false,
                message: 'Staff cannot delete existing payment transactions. Only Admin can delete payment records.'
            });
        }

        if (paymentType === 'Invoice') {
            const [installments] = await connection.execute(`
                SELECT payment_id
                FROM payments
                WHERE request_id = ?
                  AND payment_type = 'Installment'
                FOR UPDATE
            `, [requestId]);

            if (installments.length) {
                await connection.rollback();
                return res.status(409).json({
                    success: false,
                    message: 'This invoice cannot be deleted because installment records are attached to it. Preserve the payment history.'
                });
            }
        }

        await connection.execute(
            'DELETE FROM payments WHERE payment_id = ?',
            [paymentId]
        );

        if (paymentType === 'Installment' || paymentType === 'Invoice') {
            await refreshInvoiceStatus(connection, requestId);
        }

        await connection.commit();

        res.json({
            success: true,
            message: `${paymentType} payment deleted successfully.`
        });

    } catch (error) {
        if (transactionStarted) {
            await connection.rollback();
        }

        console.error('Delete payment error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to delete payment record.'
        });
    } finally {
        connection.release();
    }
};

module.exports = {
    getPayments,
    getPaymentOptions,
    createPayment,
    updatePayment,
    deletePayment
};
