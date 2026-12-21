const bcrypt = require('bcryptjs');
const { db } = require('../config/db');

const getStaff = async (req, res) => {
    try {
        const [rows] = await db.execute(`
            SELECT
                s.staff_id,
                s.employee_number,
                s.first_name,
                s.last_name,
                s.email,
                s.contact_number,
                s.department,
                ua.user_id,
                ua.username,
                ua.is_active
            FROM staff s
            LEFT JOIN user_accounts ua ON ua.staff_id = s.staff_id
            ORDER BY s.staff_id DESC
        `);

        res.json({ success: true, staff: rows });
    } catch (error) {
        console.error('Get staff error:', error.message);
        res.status(500).json({
            success: false,
            message: 'Failed to load staff records.'
        });
    }
};

const addStaff = async (req, res) => {
    const {
        employee_number,
        first_name,
        last_name,
        email,
        contact_number,
        department,
        username,
        password
    } = req.body;

    if (
        !employee_number || !first_name || !last_name ||
        !department || !username || !password
    ) {
        return res.status(400).json({
            success: false,
            message: 'Please complete all required fields.'
        });
    }

    if (password.length < 8) {
        return res.status(400).json({
            success: false,
            message: 'Password must be at least 8 characters.'
        });
    }

    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        const [existing] = await connection.execute(
            `SELECT user_id FROM user_accounts WHERE username = ?`,
            [username.trim()]
        );

        if (existing.length > 0) {
            await connection.rollback();
            return res.status(409).json({
                success: false,
                message: 'Username already exists.'
            });
        }

        const [staffResult] = await connection.execute(
            `INSERT INTO staff
                (employee_number, first_name, last_name, email,
                 contact_number, department)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [
                employee_number.trim(),
                first_name.trim(),
                last_name.trim(),
                email?.trim() || null,
                contact_number?.trim() || null,
                department.trim()
            ]
        );

        const passwordHash = await bcrypt.hash(password, 12);

        await connection.execute(
            `INSERT INTO user_accounts
                (username, password_hash, role, staff_id, is_active)
             VALUES (?, ?, 'Staff', ?, 1)`,
            [username.trim(), passwordHash, staffResult.insertId]
        );

        await connection.commit();

        res.status(201).json({
            success: true,
            message: 'Staff member and login account created successfully.'
        });

    } catch (error) {
        await connection.rollback();

        console.error('Add staff error:', error.message);

        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({
                success: false,
                message: 'Employee number or username already exists.'
            });
        }

        res.status(500).json({
            success: false,
            message: 'Failed to create staff account.'
        });
    } finally {
        connection.release();
    }
};

const updateStaff = async (req, res) => {
    const staffId = req.params.id;

    const {
        employee_number,
        first_name,
        last_name,
        email,
        contact_number,
        department,
        username,
        password,
        is_active
    } = req.body;

    if (
        !employee_number || !first_name || !last_name ||
        !department || !username
    ) {
        return res.status(400).json({
            success: false,
            message: 'Please complete all required fields.'
        });
    }

    if (password && password.length < 8) {
        return res.status(400).json({
            success: false,
            message: 'New password must be at least 8 characters.'
        });
    }

    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        const [staffRows] = await connection.execute(
            'SELECT staff_id FROM staff WHERE staff_id = ?',
            [staffId]
        );

        if (staffRows.length === 0) {
            await connection.rollback();
            return res.status(404).json({
                success: false,
                message: 'Staff member not found.'
            });
        }

        const [accounts] = await connection.execute(
            'SELECT user_id FROM user_accounts WHERE staff_id = ?',
            [staffId]
        );

        const [usernameRows] = await connection.execute(
            `SELECT user_id FROM user_accounts
             WHERE username = ? AND staff_id <> ?`,
            [username.trim(), staffId]
        );

        if (usernameRows.length > 0) {
            await connection.rollback();
            return res.status(409).json({
                success: false,
                message: 'Username is already being used.'
            });
        }

        await connection.execute(
            `UPDATE staff
             SET employee_number = ?,
                 first_name = ?,
                 last_name = ?,
                 email = ?,
                 contact_number = ?,
                 department = ?
             WHERE staff_id = ?`,
            [
                employee_number.trim(),
                first_name.trim(),
                last_name.trim(),
                email?.trim() || null,
                contact_number?.trim() || null,
                department.trim(),
                staffId
            ]
        );

        if (accounts.length > 0) {
            let sql = `
                UPDATE user_accounts
                SET username = ?, is_active = ?
            `;
            const values = [
                username.trim(),
                is_active === false || is_active === 0 ? 0 : 1
            ];

            if (password) {
                sql += ', password_hash = ?';
                values.push(await bcrypt.hash(password, 12));
            }

            sql += ' WHERE staff_id = ?';
            values.push(staffId);

            await connection.execute(sql, values);
        } else {
            if (!password) {
                await connection.rollback();
                return res.status(400).json({
                    success: false,
                    message: 'A password is required to create this staff login.'
                });
            }

            await connection.execute(
                `INSERT INTO user_accounts
                    (username, password_hash, role, staff_id, is_active)
                 VALUES (?, ?, 'Staff', ?, ?)`,
                [
                    username.trim(),
                    await bcrypt.hash(password, 12),
                    staffId,
                    is_active === false || is_active === 0 ? 0 : 1
                ]
            );
        }

        await connection.commit();

        res.json({
            success: true,
            message: 'Staff account updated successfully.'
        });

    } catch (error) {
        await connection.rollback();

        console.error('Update staff error:', error.message);

        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({
                success: false,
                message: 'Employee number or username already exists.'
            });
        }

        res.status(500).json({
            success: false,
            message: 'Failed to update staff account.'
        });
    } finally {
        connection.release();
    }
};

const deleteStaff = async (req, res) => {
    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        const [rows] = await connection.execute(
            'SELECT staff_id FROM staff WHERE staff_id = ?',
            [req.params.id]
        );

        if (rows.length === 0) {
            await connection.rollback();
            return res.status(404).json({
                success: false,
                message: 'Staff member not found.'
            });
        }

        await connection.execute(
            'DELETE FROM user_accounts WHERE staff_id = ?',
            [req.params.id]
        );

        await connection.execute(
            'DELETE FROM staff WHERE staff_id = ?',
            [req.params.id]
        );

        await connection.commit();

        res.json({
            success: true,
            message: 'Staff member and login account deleted successfully.'
        });

    } catch (error) {
        await connection.rollback();

        console.error('Delete staff error:', error.message);

        if (error.code === 'ER_ROW_IS_REFERENCED_2') {
            return res.status(409).json({
                success: false,
                message: 'This staff member is linked to existing records and cannot be deleted.'
            });
        }

        res.status(500).json({
            success: false,
            message: 'Failed to delete staff member.'
        });
    } finally {
        connection.release();
    }
};

module.exports = {
    getStaff,
    addStaff,
    updateStaff,
    deleteStaff
};