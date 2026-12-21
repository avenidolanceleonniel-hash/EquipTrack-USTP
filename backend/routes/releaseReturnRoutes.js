const express = require('express');
const router = express.Router();

const {
    getReleaseReturnRecords,
    releaseEquipment,
    returnEquipment
} = require('../controllers/releaseReturnController');

const {
    authenticateToken,
    authorizeRoles
} = require('../middleware/authMiddleware');

router.use(
    authenticateToken,
    authorizeRoles('Admin', 'Staff')
);

router.get('/', getReleaseReturnRecords);
router.post('/:id/release', releaseEquipment);
router.post('/:id/return', returnEquipment);

module.exports = router;
