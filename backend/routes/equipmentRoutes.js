
const express = require('express');
const router = express.Router();

const {
    getEquipment,
    addEquipment,
    updateEquipment,
    deleteEquipment
} = require('../controllers/equipmentController');

const {
    authenticateToken,
    authorizeRoles
} = require('../middleware/authMiddleware');

router.use(authenticateToken, authorizeRoles('Admin'));

router.get('/', getEquipment);
router.post('/', addEquipment);
router.put('/:id', updateEquipment);
router.delete('/:id', deleteEquipment);

module.exports = router;
