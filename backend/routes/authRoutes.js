
const express = require('express');
const router = express.Router();

const { login, logout } = require('../controllers/authController');

const {
    authenticateToken,
    authorizeRoles
} = require('../middleware/authMiddleware');

// Login
router.post('/login', login);

// Logout
router.post('/logout', authenticateToken, logout);

// Get currently logged-in user
router.get('/me', authenticateToken, (req, res) => {
    res.json({
        success: true,
        message: 'Authenticated successfully!',
        user: {
            userId: req.user.userId,
            username: req.user.username,
            role: req.user.role,
            studentId: req.user.studentId,
            staffId: req.user.staffId
        }
    });
});

// Admin-only example endpoint
router.get(
    '/admin-access',
    authenticateToken,
    authorizeRoles('Admin'),
    (req, res) => {
        res.json({
            success: true,
            message: 'Welcome, Admin!'
        });
    }
);

module.exports = router;
