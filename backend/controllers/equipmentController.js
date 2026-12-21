const { db } = require('../config/db');

const getEquipment = async (req, res) => {
    try {
        const [equipment] = await db.execute(`
            SELECT
                e.equipment_id,
                e.category_id,
                e.equipment_name,
                e.description,
                e.total_quantity,
                e.available_quantity,
                e.rental_rate,
                e.equipment_status,
                e.created_at,
                c.category_name
            FROM equipment e
            INNER JOIN categories c
                ON e.category_id = c.category_id
            ORDER BY e.equipment_id DESC
        `);

        res.json({ success: true, equipment });
    } catch (error) {
        console.error('Get equipment error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to load equipment.'
        });
    }
};

const addEquipment = async (req, res) => {
    try {
        const {
            category_id,
            equipment_name,
            description,
            total_quantity,
            available_quantity,
            rental_rate,
            equipment_status
        } = req.body;

        const categoryId = Number(category_id);
        const total = Number(total_quantity);
        const available = Number(available_quantity);
        const name = equipment_name?.trim();
        const rateText = String(rental_rate ?? '');
        const rate = Number(rateText);

        const validStatuses = ['Available', 'Unavailable', 'Maintenance'];

        if (!Number.isInteger(categoryId) || categoryId <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Please select a valid category.'
            });
        }

        if (!name || name.length > 150) {
            return res.status(400).json({
                success: false,
                message: 'Equipment name is required and must not exceed 150 characters.'
            });
        }

        if (!Number.isInteger(total) || total < 0) {
            return res.status(400).json({
                success: false,
                message: 'Total quantity must be a valid non-negative whole number.'
            });
        }

        if (!Number.isInteger(available) || available < 0 || available > total) {
            return res.status(400).json({
                success: false,
                message: 'Available quantity must be between 0 and total quantity.'
            });
        }

        if (
            !/^\d+(\.\d{1,2})?$/.test(rateText) ||
            !Number.isFinite(rate) ||
            rate > 99999999.99
        ) {
            return res.status(400).json({
                success: false,
                message: 'Rental rate must be a valid non-negative amount with up to two decimal places.'
            });
        }

        if (!validStatuses.includes(equipment_status)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid equipment status.'
            });
        }

        const [categories] = await db.execute(
            'SELECT category_id FROM categories WHERE category_id = ?',
            [categoryId]
        );

        if (categories.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Selected category was not found.'
            });
        }

        const [result] = await db.execute(`
            INSERT INTO equipment (
                category_id,
                equipment_name,
                description,
                total_quantity,
                available_quantity,
                rental_rate,
                equipment_status
            )
            VALUES (?, ?, ?, ?, ?, ?, ?)
        `, [
            categoryId,
            name,
            description?.trim() || null,
            total,
            available,
            rate,
            equipment_status
        ]);

        res.status(201).json({
            success: true,
            message: 'Equipment added successfully.',
            equipmentId: result.insertId
        });
    } catch (error) {
        console.error('Add equipment error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to add equipment.'
        });
    }
};

const updateEquipment = async (req, res) => {
    try {
        const equipmentId = Number(req.params.id);

        const {
            category_id,
            equipment_name,
            description,
            total_quantity,
            available_quantity,
            rental_rate,
            equipment_status
        } = req.body;

        const categoryId = Number(category_id);
        const total = Number(total_quantity);
        const available = Number(available_quantity);
        const name = equipment_name?.trim();
        const rateText = String(rental_rate ?? '');
        const rate = Number(rateText);

        const validStatuses = ['Available', 'Unavailable', 'Maintenance'];

        if (!Number.isInteger(equipmentId) || equipmentId <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Invalid equipment ID.'
            });
        }

        if (!Number.isInteger(categoryId) || categoryId <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Please select a valid category.'
            });
        }

        if (!name || name.length > 150) {
            return res.status(400).json({
                success: false,
                message: 'Equipment name is required and must not exceed 150 characters.'
            });
        }

        if (!Number.isInteger(total) || total < 0) {
            return res.status(400).json({
                success: false,
                message: 'Total quantity must be a valid non-negative whole number.'
            });
        }

        if (!Number.isInteger(available) || available < 0 || available > total) {
            return res.status(400).json({
                success: false,
                message: 'Available quantity must be between 0 and total quantity.'
            });
        }

        if (
            !/^\d+(\.\d{1,2})?$/.test(rateText) ||
            !Number.isFinite(rate) ||
            rate > 99999999.99
        ) {
            return res.status(400).json({
                success: false,
                message: 'Rental rate must be a valid non-negative amount with up to two decimal places.'
            });
        }

        if (!validStatuses.includes(equipment_status)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid equipment status.'
            });
        }

        const [result] = await db.execute(`
            UPDATE equipment
            SET
                category_id = ?,
                equipment_name = ?,
                description = ?,
                total_quantity = ?,
                available_quantity = ?,
                rental_rate = ?,
                equipment_status = ?
            WHERE equipment_id = ?
        `, [
            categoryId,
            name,
            description?.trim() || null,
            total,
            available,
            rate,
            equipment_status,
            equipmentId
        ]);

        if (result.affectedRows === 0) {
            const [existing] = await db.execute(
                'SELECT equipment_id FROM equipment WHERE equipment_id = ?',
                [equipmentId]
            );

            if (existing.length === 0) {
                return res.status(404).json({
                    success: false,
                    message: 'Equipment not found.'
                });
            }
        }

        res.json({
            success: true,
            message: 'Equipment updated successfully.'
        });
    } catch (error) {
        if (error.code === 'ER_NO_REFERENCED_ROW_2') {
            return res.status(404).json({
                success: false,
                message: 'Selected category was not found.'
            });
        }

        console.error('Update equipment error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to update equipment.'
        });
    }
};

const deleteEquipment = async (req, res) => {
    try {
        const equipmentId = Number(req.params.id);

        if (!Number.isInteger(equipmentId) || equipmentId <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Invalid equipment ID.'
            });
        }

        const [existing] = await db.execute(
            'SELECT equipment_id FROM equipment WHERE equipment_id = ?',
            [equipmentId]
        );

        if (existing.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Equipment not found.'
            });
        }

        await db.execute(
            'DELETE FROM equipment WHERE equipment_id = ?',
            [equipmentId]
        );

        res.json({
            success: true,
            message: 'Equipment deleted successfully.'
        });
    } catch (error) {
        if (
            error.code === 'ER_ROW_IS_REFERENCED_2' ||
            error.code === 'ER_ROW_IS_REFERENCED'
        ) {
            return res.status(409).json({
                success: false,
                message: 'This equipment is linked to existing borrowing or maintenance records and cannot be deleted.'
            });
        }

        console.error('Delete equipment error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to delete equipment.'
        });
    }
};

module.exports = {
    getEquipment,
    addEquipment,
    updateEquipment,
    deleteEquipment
};
