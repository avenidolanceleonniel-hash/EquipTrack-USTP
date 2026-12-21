const express = require('express');
const router = express.Router();

const {
    getTimeLogs,
    deleteTimeLog
} = require('../controllers/timeLogsController');

const {
    authenticateToken,
    authorizeRoles
} = require('../middleware/authMiddleware');

router.get(
    '/',
    authenticateToken,
    authorizeRoles('Admin', 'Staff'),
    getTimeLogs
);

router.delete(
    '/:id',
    authenticateToken,
    authorizeRoles('Admin'),
    deleteTimeLog
);

module.exports = router;
