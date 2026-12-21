const express = require('express');
const router = express.Router();

const {
    getNotifications,
    getNotificationOptions,
    createNotification,
    updateNotificationStatus,
    deleteNotification,
    getMyNotifications,
    updateMyNotificationStatus
} = require('../controllers/notificationsController');

const {
    authenticateToken,
    authorizeRoles
} = require('../middleware/authMiddleware');

// STUDENT AND STAFF: Own notifications only
router.get(
    '/mine',
    authenticateToken,
    authorizeRoles('Student', 'Staff'),
    getMyNotifications
);

router.patch(
    '/mine/:id/status',
    authenticateToken,
    authorizeRoles('Student', 'Staff'),
    updateMyNotificationStatus
);

// ADMIN: Full notification management
router.use(
    authenticateToken,
    authorizeRoles('Admin')
);

router.get('/', getNotifications);
router.get('/options', getNotificationOptions);
router.post('/', createNotification);
router.patch('/:id/status', updateNotificationStatus);
router.delete('/:id', deleteNotification);

module.exports = router;
