const { db } = require('../config/db');

const getEquipment = async (req, res) => {
    try {
        const [equipment] = await db.execute(`
            SELECT
                e.equipment_id,
                e.category_id,
                e.equipment_name,
                e.description,
                e.image_url,
                e.total_quantity,
                e.available_quantity,
                e.rental_rate,
                e.equipment_status,
                e.created_at,
                c.category_name
            FROM equipment e
            INNER JOIN categories c
                ON e.category_id = c.category_id
            WHERE e.is_archived = 0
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

const getEquipmentById = async (req, res) => {
    try {
        const equipmentId = Number(req.params.id);

        if (!Number.isInteger(equipmentId) || equipmentId <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Invalid equipment ID.'
            });
        }

        const [rows] = await db.execute(`
            SELECT
                e.equipment_id,
                e.category_id,
                e.equipment_name,
                e.description,
                e.image_url,
                e.total_quantity,
                e.available_quantity,
                e.rental_rate,
                e.equipment_status,
                e.created_at,
                c.category_name
            FROM equipment e
            INNER JOIN categories c
                ON e.category_id = c.category_id
            WHERE e.equipment_id = ?
              AND e.is_archived = 0
            LIMIT 1
        `, [equipmentId]);

        if (!rows.length) {
            return res.status(404).json({
                success: false,
                message: 'Equipment not found.'
            });
        }

        return res.json({
            success: true,
            equipment: rows[0]
        });
    } catch (error) {
        console.error('Get equipment details error:', error);
        return res.status(500).json({
            success: false,
            message: 'Failed to load equipment details.'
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
            rental_rate,
            equipment_status
        } = req.body;

        const categoryId = Number(category_id);
        const total = Number(total_quantity);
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

        if (
            !/^\d+(\.\d{1,2})?$/.test(rateText) ||
            !Number.isFinite(rate) ||
            rate > 99999999.99
        ) {
            return res.status(400).json({
                success: false,
                message: 'Rental rate must be a valid non-negative amount.'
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

        if (!categories.length) {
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
            total,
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
            rental_rate,
            equipment_status
        } = req.body;

        const categoryId = Number(category_id);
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

        if (
            !/^\d+(\.\d{1,2})?$/.test(rateText) ||
            !Number.isFinite(rate) ||
            rate > 99999999.99
        ) {
            return res.status(400).json({
                success: false,
                message: 'Invalid rental rate.'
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
                rental_rate = ?,
                equipment_status = ?
            WHERE equipment_id = ?
              AND is_archived = 0
        `, [
            categoryId,
            name,
            description?.trim() || null,
            rate,
            equipment_status,
            equipmentId
        ]);

        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                message: 'Active equipment record not found.'
            });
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

const adjustInventory = async (req, res) => {
    const equipmentId = Number(req.params.id);
    const { adjustmentType, quantity, reason } = req.body;
    const amount = Number(quantity);

    if (!Number.isInteger(equipmentId) || equipmentId <= 0) {
        return res.status(400).json({
            success: false,
            message: 'Invalid equipment ID.'
        });
    }

    if (!['Increase', 'Decrease'].includes(adjustmentType)) {
        return res.status(400).json({
            success: false,
            message: 'Adjustment type must be Increase or Decrease.'
        });
    }

    if (!Number.isInteger(amount) || amount <= 0) {
        return res.status(400).json({
            success: false,
            message: 'Adjustment quantity must be a positive whole number.'
        });
    }

    if (!reason || !reason.trim()) {
        return res.status(400).json({
            success: false,
            message: 'An adjustment reason is required.'
        });
    }

    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        const [rows] = await connection.execute(`
            SELECT equipment_id, total_quantity, available_quantity
            FROM equipment
            WHERE equipment_id = ?
              AND is_archived = 0
            FOR UPDATE
        `, [equipmentId]);

        if (!rows.length) {
            await connection.rollback();
            return res.status(404).json({
                success: false,
                message: 'Active equipment record not found.'
            });
        }

        const item = rows[0];
        const totalBefore = Number(item.total_quantity);
        const availableBefore = Number(item.available_quantity);

        let totalAfter;
        let availableAfter;

        if (adjustmentType === 'Increase') {
            totalAfter = totalBefore + amount;
            availableAfter = availableBefore + amount;
        } else {
            if (amount > availableBefore) {
                await connection.rollback();
                return res.status(400).json({
                    success: false,
                    message: `Only ${availableBefore} unit(s) are available for inventory reduction.`
                });
            }

            totalAfter = totalBefore - amount;
            availableAfter = availableBefore - amount;
        }

        await connection.execute(`
            UPDATE equipment
            SET total_quantity = ?, available_quantity = ?
            WHERE equipment_id = ?
        `, [totalAfter, availableAfter, equipmentId]);

        await connection.execute(`
            INSERT INTO inventory_adjustments (
                equipment_id,
                adjustment_type,
                quantity,
                quantity_before,
                quantity_after,
                available_before,
                available_after,
                reason,
                adjusted_by_user_id
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, [
            equipmentId,
            adjustmentType,
            amount,
            totalBefore,
            totalAfter,
            availableBefore,
            availableAfter,
            reason.trim(),
            req.user.userId
        ]);

        await connection.commit();

        res.json({
            success: true,
            message: 'Inventory adjusted successfully.',
            inventory: {
                totalBefore,
                totalAfter,
                availableBefore,
                availableAfter
            }
        });
    } catch (error) {
        await connection.rollback();
        console.error('Inventory adjustment error:', error);

        res.status(500).json({
            success: false,
            message: 'Failed to adjust inventory.'
        });
    } finally {
        connection.release();
    }
};

const archiveEquipment = async (req, res) => {
    const equipmentId = Number(req.params.id);

    if (!Number.isInteger(equipmentId) || equipmentId <= 0) {
        return res.status(400).json({
            success: false,
            message: 'Invalid equipment ID.'
        });
    }

    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        const [rows] = await connection.execute(`
            SELECT equipment_id
            FROM equipment
            WHERE equipment_id = ?
              AND is_archived = 0
            FOR UPDATE
        `, [equipmentId]);

        if (!rows.length) {
            await connection.rollback();
            return res.status(404).json({
                success: false,
                message: 'Active equipment record not found.'
            });
        }

        const [borrowingRows] = await connection.execute(`
            SELECT COALESCE(
                SUM(quantity_released - quantity_returned), 0
            ) AS outstanding_quantity
            FROM borrowing_details
            WHERE equipment_id = ?
        `, [equipmentId]);

        const outstanding = Number(
            borrowingRows[0].outstanding_quantity
        );

        if (outstanding > 0) {
            await connection.rollback();
            return res.status(409).json({
                success: false,
                message: `Cannot archive equipment with ${outstanding} outstanding borrowed unit(s).`
            });
        }

        const [maintenanceRows] = await connection.execute(`
            SELECT COUNT(*) AS active_records
            FROM maintenance
            WHERE equipment_id = ?
              AND maintenance_status IN ('Pending', 'In Progress')
        `, [equipmentId]);

        if (Number(maintenanceRows[0].active_records) > 0) {
            await connection.rollback();
            return res.status(409).json({
                success: false,
                message: 'Cannot archive equipment while it has active maintenance records.'
            });
        }

        await connection.execute(`
            UPDATE equipment
            SET
                is_archived = 1,
                archived_at = NOW(),
                archived_by_user_id = ?
            WHERE equipment_id = ?
        `, [req.user.userId, equipmentId]);

        await connection.commit();

        res.json({
            success: true,
            message: 'Equipment archived successfully.'
        });
    } catch (error) {
        await connection.rollback();
        console.error('Archive equipment error:', error);

        res.status(500).json({
            success: false,
            message: 'Failed to archive equipment.'
        });
    } finally {
        connection.release();
    }
};


const cloudinary = require('../config/cloudinary');

const uploadEquipmentImage = async (req, res) => {
    const equipmentId = Number(req.params.id);

    if (!Number.isInteger(equipmentId) || equipmentId <= 0) {
        return res.status(400).json({
            success: false,
            message: 'Invalid equipment ID.'
        });
    }

    if (!req.file || !req.file.buffer) {
        return res.status(400).json({
            success: false,
            message: 'Please select an equipment image.'
        });
    }

    if (
        !process.env.CLOUDINARY_CLOUD_NAME ||
        !process.env.CLOUDINARY_API_KEY ||
        !process.env.CLOUDINARY_API_SECRET
    ) {
        return res.status(500).json({
            success: false,
            message: 'Image storage is not configured.'
        });
    }

    let uploadedPublicId = null;

    try {
        const [rows] = await db.execute(
            'SELECT image_url FROM equipment WHERE equipment_id = ? AND is_archived = 0',
            [equipmentId]
        );

        if (!rows.length) {
            return res.status(404).json({
                success: false,
                message: 'Active equipment record not found.'
            });
        }

        const uploadResult = await new Promise((resolve, reject) => {
            const stream = cloudinary.uploader.upload_stream(
                {
                    folder: 'equiptrack/equipment',
                    resource_type: 'image',
                    allowed_formats: ['jpg', 'jpeg', 'png', 'webp'],
                    public_id: `equipment-${equipmentId}-${Date.now()}`,
                    overwrite: false
                },
                (error, result) => {
                    if (error) return reject(error);
                    resolve(result);
                }
            );

            stream.end(req.file.buffer);
        });

        uploadedPublicId = uploadResult.public_id;

        await db.execute(
            'UPDATE equipment SET image_url = ? WHERE equipment_id = ? AND is_archived = 0',
            [uploadResult.secure_url, equipmentId]
        );

        const oldImage = rows[0].image_url;

        if (
            oldImage &&
            oldImage.includes('res.cloudinary.com/')
        ) {
            const oldPublicId = cloudinary.utils.extractPublicId(oldImage);

            if (oldPublicId && oldPublicId !== uploadedPublicId) {
                try {
                    await cloudinary.uploader.destroy(oldPublicId, {
                        resource_type: 'image',
                        invalidate: true
                    });
                } catch (deleteError) {
                    console.error(
                        'Previous Cloudinary image cleanup failed:',
                        deleteError.message
                    );
                }
            }
        }

        return res.json({
            success: true,
            message: 'Equipment image uploaded successfully.',
            image_url: uploadResult.secure_url
        });

    } catch (error) {
        if (uploadedPublicId) {
            try {
                await cloudinary.uploader.destroy(uploadedPublicId, {
                    resource_type: 'image'
                });
            } catch (cleanupError) {
                console.error(
                    'New Cloudinary image cleanup failed:',
                    cleanupError.message
                );
            }
        }

        console.error('Upload equipment image error:', error);

        return res.status(500).json({
            success: false,
            message: 'Failed to save equipment image.'
        });
    }
};

module.exports = {
    getEquipment,
    getEquipmentById,
    uploadEquipmentImage,
    addEquipment,
    updateEquipment,
    adjustInventory,
    archiveEquipment
};