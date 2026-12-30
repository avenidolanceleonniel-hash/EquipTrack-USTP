
const { db } = require('../config/db');

const getCategories = async (req, res) => {
    try {
        const [categories] = await db.execute(`
            SELECT
                c.category_id,
                c.category_name,
                c.description,
                c.created_at,
                COUNT(e.equipment_id) AS equipment_count
            FROM categories c
            LEFT JOIN equipment e
                ON c.category_id = e.category_id
               AND e.is_archived = 0
            GROUP BY
                c.category_id,
                c.category_name,
                c.description,
                c.created_at
            ORDER BY c.category_id DESC
        `);

        res.json({ success: true, categories });
    } catch (error) {
        console.error('Get categories error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to load categories.'
        });
    }
};

const addCategory = async (req, res) => {
    try {
        const { category_name, description } = req.body;

        if (!category_name?.trim()) {
            return res.status(400).json({
                success: false,
                message: 'Category name is required.'
            });
        }

        const name = category_name.trim();

        if (name.length > 100) {
            return res.status(400).json({
                success: false,
                message: 'Category name must not exceed 100 characters.'
            });
        }

        const [result] = await db.execute(`
            INSERT INTO categories (category_name, description)
            VALUES (?, ?)
        `, [name, description?.trim() || null]);

        res.status(201).json({
            success: true,
            message: 'Category added successfully.',
            categoryId: result.insertId
        });
    } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({
                success: false,
                message: 'That category name already exists.'
            });
        }

        console.error('Add category error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to add category.'
        });
    }
};

const updateCategory = async (req, res) => {
    try {
        const categoryId = Number(req.params.id);
        const { category_name, description } = req.body;

        if (!Number.isInteger(categoryId) || categoryId <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Invalid category ID.'
            });
        }

        if (!category_name?.trim()) {
            return res.status(400).json({
                success: false,
                message: 'Category name is required.'
            });
        }

        const name = category_name.trim();

        if (name.length > 100) {
            return res.status(400).json({
                success: false,
                message: 'Category name must not exceed 100 characters.'
            });
        }

        const [result] = await db.execute(`
            UPDATE categories
            SET category_name = ?, description = ?
            WHERE category_id = ?
        `, [name, description?.trim() || null, categoryId]);

        if (result.affectedRows === 0) {
            const [existing] = await db.execute(
                'SELECT category_id FROM categories WHERE category_id = ?',
                [categoryId]
            );

            if (existing.length === 0) {
                return res.status(404).json({
                    success: false,
                    message: 'Category not found.'
                });
            }
        }

        res.json({
            success: true,
            message: 'Category updated successfully.'
        });
    } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({
                success: false,
                message: 'That category name already exists.'
            });
        }

        console.error('Update category error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to update category.'
        });
    }
};

const deleteCategory = async (req, res) => {
    try {
        const categoryId = Number(req.params.id);

        if (!Number.isInteger(categoryId) || categoryId <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Invalid category ID.'
            });
        }

        const [categories] = await db.execute(
            'SELECT category_id FROM categories WHERE category_id = ?',
            [categoryId]
        );

        if (categories.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Category not found.'
            });
        }

        const [equipment] = await db.execute(
            'SELECT COUNT(*) AS total FROM equipment WHERE category_id = ?',
            [categoryId]
        );

        if (Number(equipment[0].total) > 0) {
            return res.status(409).json({
                success: false,
                message: 'This category has equipment assigned to it. Move or remove that equipment before deleting the category.'
            });
        }

        await db.execute(
            'DELETE FROM categories WHERE category_id = ?',
            [categoryId]
        );

        res.json({
            success: true,
            message: 'Category deleted successfully.'
        });
    } catch (error) {
        if (error.code === 'ER_ROW_IS_REFERENCED_2') {
            return res.status(409).json({
                success: false,
                message: 'This category is still being used by equipment and cannot be deleted.'
            });
        }

        console.error('Delete category error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to delete category.'
        });
    }
};

module.exports = {
    getCategories,
    addCategory,
    updateCategory,
    deleteCategory
};
