const express = require('express');
const router = express.Router();

const {
    getBorrowingRequests,
    getBorrowingOptions,
    createBorrowingRequest,
    updateBorrowingStatus
} = require('../controllers/borrowingController');

const {
    authenticateToken,
    authorizeRoles
} = require('../middleware/authMiddleware');

router.get(
    '/',
    authenticateToken,
    authorizeRoles('Admin', 'Staff'),
    getBorrowingRequests
);

router.get(
    '/options',
    authenticateToken,
    authorizeRoles('Admin', 'Staff'),
    getBorrowingOptions
);

router.post(
    '/',
    authenticateToken,
    authorizeRoles('Admin'),
    createBorrowingRequest
);

router.put(
    '/:id/status',
    authenticateToken,
    authorizeRoles('Admin', 'Staff'),
    updateBorrowingStatus
);

module.exports = router;
