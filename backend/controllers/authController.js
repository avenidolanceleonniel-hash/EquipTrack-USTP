
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { db } = require('../config/db');

const login = async (req, res) => {
    try {
        const { username, password } = req.body;

        // Check required fields
        if (!username || !password) {
            return res.status(400).json({
                success: false,
                message: 'Username and password are required.'
            });
        }

        // Find account by username
        const [accounts] = await db.execute(
            `SELECT
                user_id,
                username,
                password_hash,
                role,
                student_id,
                staff_id,
                is_active
             FROM user_accounts
             WHERE username = ?
             LIMIT 1`,
            [username.trim()]
        );

        // Account does not exist
        if (accounts.length === 0) {
            return res.status(401).json({
                success: false,
                message: 'Invalid username or password.'
            });
        }

        const account = accounts[0];

        // Check if account is active
        if (account.is_active !== 1) {
            return res.status(403).json({
                success: false,
                message: 'This account is inactive. Please contact the administrator.'
            });
        }

        // Verify password
        const passwordMatch = await bcrypt.compare(
            password,
            account.password_hash
        );

        if (!passwordMatch) {
            return res.status(401).json({
                success: false,
                message: 'Invalid username or password.'
            });
        }

        // Check JWT configuration
        if (!process.env.JWT_SECRET) {
            throw new Error('JWT_SECRET is not configured.');
        }

        // Generate authentication token
        const token = jwt.sign(
            {
                userId: account.user_id,
                username: account.username,
                role: account.role,
                studentId: account.student_id,
                staffId: account.staff_id
            },
            process.env.JWT_SECRET,
            { expiresIn: '8h' }
        );

        // Send successful login response
        return res.status(200).json({
            success: true,
            message: 'Login successful!',
            token,
            user: {
                userId: account.user_id,
                username: account.username,
                role: account.role,
                studentId: account.student_id,
                staffId: account.staff_id
            }
        });

    } catch (error) {
        console.error('Login error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'An error occurred during login.'
        });
    }
};

// Logout
const logout = async (req, res) => {
    try {
        const token = req.token;

        // Decode token expiration
        const decoded = jwt.decode(token);

        const expiresAt = new Date(decoded.exp * 1000);

        // Add token to revoked tokens table
        await db.execute(
            `INSERT INTO revoked_tokens (token, expires_at)
             VALUES (?, ?)`,
            [token, expiresAt]
        );

        return res.status(200).json({
            success: true,
            message: 'Logout successful!'
        });

    } catch (error) {
        console.error('Logout error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'An error occurred during logout.'
        });
    }
};

module.exports = { login, logout };