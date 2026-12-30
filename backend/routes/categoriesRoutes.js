const express = require('express');
const router = express.Router();

const {
    getCategories,
    addCategory,
    updateCategory,
    deleteCategory
} = require('../controllers/categoriesController');

const {
    authenticateToken,
    authorizeRoles
} = require('../middleware/authMiddleware');

router.use(authenticateToken);

router.get('/', authorizeRoles('Admin', 'Staff'), getCategories);

router.post('/', authorizeRoles('Admin'), addCategory);
router.put('/:id', authorizeRoles('Admin'), updateCategory);
router.delete('/:id', authorizeRoles('Admin'), deleteCategory);

module.exports = router;
