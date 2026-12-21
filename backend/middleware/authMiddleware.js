
const jwt = require('jsonwebtoken');
const { db } = require('../config/db');

// Verify JWT token
const authenticateToken = async (req, res, next) => {
    const authHeader = req.headers.authorization;

    const token = authHeader && authHeader.startsWith('Bearer ')
        ? authHeader.split(' ')[1]
        : null;

    if (!token) {
        return res.status(401).json({
            success: false,
            message: 'Access denied. Authentication token required.'
        });
    }

    try {
        // Verify token
        const decoded = jwt.verify(token, process.env.JWT_SECRET);

        // Check if token has been revoked
        const [revokedTokens] = await db.execute(
            'SELECT id FROM revoked_tokens WHERE token = ? LIMIT 1',
            [token]
        );

        if (revokedTokens.length > 0) {
            return res.status(401).json({
                success: false,
                message: 'This session has been logged out. Please log in again.'
            });
        }

        req.user = decoded;
        req.token = token;

        next();

    } catch (error) {
        if (error.name === 'JsonWebTokenError' ||
            error.name === 'TokenExpiredError') {
            return res.status(403).json({
                success: false,
                message: 'Invalid or expired authentication token.'
            });
        }

        console.error('Authentication error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Authentication verification failed.'
        });
    }
};

// Check user role
const authorizeRoles = (...allowedRoles) => {
    return (req, res, next) => {
        if (!req.user || !allowedRoles.includes(req.user.role)) {
            return res.status(403).json({
                success: false,
                message: 'Access denied. You do not have permission.'
            });
        }

        next();
    };
};

module.exports = {
    authenticateToken,
    authorizeRoles
};
