const express = require('express');
const router = express.Router();

const {
    getEquipment,
    getEquipmentById,
    uploadEquipmentImage,
    addEquipment,
    updateEquipment,
    adjustInventory,
    archiveEquipment
} = require('../controllers/equipmentController');

const {
    authenticateToken,
    authorizeRoles
} = require('../middleware/authMiddleware');

const equipmentUpload = require('../middleware/equipmentUpload');

router.use(authenticateToken);

router.get('/', authorizeRoles('Admin', 'Staff'), getEquipment);
router.get('/:id', authorizeRoles('Admin', 'Staff'), getEquipmentById);

router.post('/', authorizeRoles('Admin', 'Staff'), addEquipment);

router.put('/:id', authorizeRoles('Admin', 'Staff'), updateEquipment);
router.post(
    '/:id/image',
    authorizeRoles('Admin', 'Staff'),
    (req, res, next) => {
        equipmentUpload.single('image')(req, res, (error) => {
            if (error) {
                return res.status(400).json({
                    success: false,
                    message: error.message || 'Image upload failed.'
                });
            }
            next();
        });
    },
    uploadEquipmentImage
);

router.post(
    '/:id/adjust-inventory',
    authorizeRoles('Admin', 'Staff'),
    adjustInventory
);

router.patch(
    '/:id/archive',
    authorizeRoles('Admin'),
    archiveEquipment
);

module.exports = router;
