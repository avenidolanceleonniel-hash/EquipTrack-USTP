const express = require('express');
const router = express.Router();

const {
    getStaff,
    addStaff,
    updateStaff,
    deleteStaff
} = require('../controllers/staffController');

const {
    authenticateToken,
    authorizeRoles
} = require('../middleware/authMiddleware');

router.use(authenticateToken, authorizeRoles('Admin'));

router.get('/', getStaff);
router.post('/', addStaff);
router.put('/:id', updateStaff);
router.delete('/:id', deleteStaff);

module.exports = router;