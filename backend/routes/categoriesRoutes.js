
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

router.use(authenticateToken, authorizeRoles('Admin'));

router.get('/', getCategories);
router.post('/', addCategory);
router.put('/:id', updateCategory);
router.delete('/:id', deleteCategory);

module.exports = router;
