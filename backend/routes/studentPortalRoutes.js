const express = require('express');
const router = express.Router();
const { getMyProfile } = require('../controllers/studentProfileController');

const {
    getStudentEquipment,
    getStudentEquipmentById,
    getMyBorrowingRequests,
    createMyBorrowingRequest,
    getMyPayments
} = require('../controllers/studentPortalController');

const {
    authenticateToken,
    authorizeRoles
} = require('../middleware/authMiddleware');

router.use(authenticateToken, authorizeRoles('Student'));

router.get('/equipment', getStudentEquipment);
router.get('/equipment/:id', getStudentEquipmentById);
router.get('/profile', getMyProfile);
router.get('/payments', getMyPayments);
router.get('/borrowing', getMyBorrowingRequests);
router.post('/borrowing', createMyBorrowingRequest);

module.exports = router;


