const express = require('express');
const router = express.Router();

const {
    getMaintenanceRecords,
    getMaintenanceOptions,
    createMaintenance,
    updateMaintenance,
    completeMaintenance,
    deleteMaintenance
} = require('../controllers/maintenanceController');

const {
    authenticateToken,
    authorizeRoles
} = require('../middleware/authMiddleware');

router.use(
    authenticateToken,
    authorizeRoles('Admin', 'Staff')
);

router.get('/', getMaintenanceRecords);
router.get('/options', getMaintenanceOptions);
router.post('/', createMaintenance);
router.put('/:id', updateMaintenance);
router.patch('/:id/complete', completeMaintenance);
router.delete('/:id', deleteMaintenance);

module.exports = router;
