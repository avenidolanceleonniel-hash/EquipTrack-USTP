const { db } = require('../config/db');

const getMaintenanceRecords = async (req, res) => {
    try {
        const [records] = await db.execute(`
            SELECT
                m.maintenance_id,
                m.equipment_id,
                e.equipment_name,
                m.quantity_affected,
                m.staff_id,
                CASE
                    WHEN m.staff_id IS NULL THEN 'Unassigned'
                    ELSE CONCAT(s.first_name, ' ', s.last_name)
                END AS assigned_staff,
                m.maintenance_description,
                m.maintenance_date,
                m.completion_date,
                m.maintenance_status,
                m.remarks
            FROM maintenance m
            INNER JOIN equipment e
                ON m.equipment_id = e.equipment_id
            LEFT JOIN staff s
                ON m.staff_id = s.staff_id
            ORDER BY m.maintenance_id DESC
        `);

        res.json({
            success: true,
            records
        });

    } catch (error) {
        console.error('Get maintenance records error:', error);

        res.status(500).json({
            success: false,
            message: 'Failed to retrieve maintenance records.'
        });
    }
};

const getMaintenanceOptions = async (req, res) => {
    try {
        const [equipment] = await db.execute(`
            SELECT
                equipment_id,
                equipment_name,
                total_quantity,
                available_quantity,
                equipment_status
            FROM equipment
            ORDER BY equipment_name ASC
        `);

        const [staff] = await db.execute(`
            SELECT
                staff_id,
                employee_number,
                first_name,
                last_name
            FROM staff
            ORDER BY first_name ASC
        `);

        res.json({
            success: true,
            equipment,
            staff
        });

    } catch (error) {
        console.error('Get maintenance options error:', error);

        res.status(500).json({
            success: false,
            message: 'Failed to retrieve maintenance options.'
        });
    }
};

const createMaintenance = async (req, res) => {
    const {
        equipmentId,
        quantityAffected,
        staffId,
        description,
        maintenanceDate,
        remarks
    } = req.body;

    const equipmentID = Number(equipmentId);
    const quantity = Number(quantityAffected);
    const assignedStaff = staffId ? Number(staffId) : null;

    if (
        !Number.isInteger(equipmentID) ||
        equipmentID <= 0 ||
        !Number.isInteger(quantity) ||
        quantity <= 0 ||
        !description ||
        !description.trim() ||
        !maintenanceDate
    ) {
        return res.status(400).json({
            success: false,
            message: 'Please provide valid equipment, quantity, description, and maintenance date.'
        });
    }

    if (assignedStaff !== null &&
        (!Number.isInteger(assignedStaff) || assignedStaff <= 0)) {
        return res.status(400).json({
            success: false,
            message: 'Invalid assigned staff.'
        });
    }

    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        const [equipmentRows] = await connection.execute(`
            SELECT
                equipment_id,
                equipment_name,
                available_quantity
            FROM equipment
            WHERE equipment_id = ?
            FOR UPDATE
        `, [equipmentID]);

        if (equipmentRows.length === 0) {
            await connection.rollback();

            return res.status(404).json({
                success: false,
                message: 'Equipment not found.'
            });
        }

        const equipment = equipmentRows[0];

        if (quantity > Number(equipment.available_quantity)) {
            await connection.rollback();

            return res.status(400).json({
                success: false,
                message: `Only ${equipment.available_quantity} ${equipment.equipment_name} available for maintenance.`
            });
        }

        await connection.execute(`
            UPDATE equipment
            SET available_quantity = available_quantity - ?
            WHERE equipment_id = ?
        `, [quantity, equipmentID]);

        await connection.execute(`
            INSERT INTO maintenance (
                equipment_id,
                quantity_affected,
                staff_id,
                maintenance_description,
                maintenance_date,
                maintenance_status,
                remarks
            )
            VALUES (?, ?, ?, ?, ?, 'Pending', ?)
        `, [
            equipmentID,
            quantity,
            assignedStaff,
            description.trim(),
            maintenanceDate,
            remarks || null
        ]);

        await connection.commit();

        res.status(201).json({
            success: true,
            message: 'Maintenance record added successfully.'
        });

    } catch (error) {
        await connection.rollback();
        console.error('Create maintenance error:', error);

        res.status(500).json({
            success: false,
            message: 'Failed to add maintenance record.'
        });

    } finally {
        connection.release();
    }
};

const updateMaintenance = async (req, res) => {
    const maintenanceId = Number(req.params.id);

    const {
        staffId,
        description,
        maintenanceDate,
        remarks
    } = req.body;

    const assignedStaff = staffId ? Number(staffId) : null;

    if (
        !Number.isInteger(maintenanceId) ||
        maintenanceId <= 0 ||
        !description ||
        !description.trim() ||
        !maintenanceDate
    ) {
        return res.status(400).json({
            success: false,
            message: 'Please provide valid maintenance details.'
        });
    }

    if (assignedStaff !== null &&
        (!Number.isInteger(assignedStaff) || assignedStaff <= 0)) {
        return res.status(400).json({
            success: false,
            message: 'Invalid assigned staff.'
        });
    }

    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        const [records] = await connection.execute(`
            SELECT maintenance_id, maintenance_status
            FROM maintenance
            WHERE maintenance_id = ?
            FOR UPDATE
        `, [maintenanceId]);

        if (records.length === 0) {
            await connection.rollback();

            return res.status(404).json({
                success: false,
                message: 'Maintenance record not found.'
            });
        }

        if (records[0].maintenance_status === 'Completed') {
            await connection.rollback();

            return res.status(400).json({
                success: false,
                message: 'Completed maintenance records cannot be edited.'
            });
        }

        await connection.execute(`
            UPDATE maintenance
            SET
                staff_id = ?,
                maintenance_description = ?,
                maintenance_date = ?,
                remarks = ?
            WHERE maintenance_id = ?
        `, [
            assignedStaff,
            description.trim(),
            maintenanceDate,
            remarks || null,
            maintenanceId
        ]);

        await connection.commit();

        res.json({
            success: true,
            message: 'Maintenance record updated successfully.'
        });

    } catch (error) {
        await connection.rollback();
        console.error('Update maintenance error:', error);

        res.status(500).json({
            success: false,
            message: 'Failed to update maintenance record.'
        });

    } finally {
        connection.release();
    }
};

const completeMaintenance = async (req, res) => {
    const maintenanceId = Number(req.params.id);

    if (!Number.isInteger(maintenanceId) || maintenanceId <= 0) {
        return res.status(400).json({
            success: false,
            message: 'Invalid maintenance ID.'
        });
    }

    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        const [records] = await connection.execute(`
            SELECT
                maintenance_id,
                equipment_id,
                quantity_affected,
                maintenance_status
            FROM maintenance
            WHERE maintenance_id = ?
            FOR UPDATE
        `, [maintenanceId]);

        if (records.length === 0) {
            await connection.rollback();

            return res.status(404).json({
                success: false,
                message: 'Maintenance record not found.'
            });
        }

        const record = records[0];

        if (record.maintenance_status === 'Completed') {
            await connection.rollback();

            return res.status(400).json({
                success: false,
                message: 'This maintenance record is already completed.'
            });
        }

        const [equipmentRows] = await connection.execute(`
            SELECT
                total_quantity,
                available_quantity
            FROM equipment
            WHERE equipment_id = ?
            FOR UPDATE
        `, [record.equipment_id]);

        if (equipmentRows.length === 0) {
            await connection.rollback();

            return res.status(404).json({
                success: false,
                message: 'Related equipment not found.'
            });
        }

        const equipment = equipmentRows[0];

        const restoredQuantity =
            Number(equipment.available_quantity) +
            Number(record.quantity_affected);

        if (restoredQuantity > Number(equipment.total_quantity)) {
            await connection.rollback();

            return res.status(409).json({
                success: false,
                message: 'Cannot restore stock because the resulting available quantity would exceed total inventory.'
            });
        }

        await connection.execute(`
            UPDATE equipment
            SET available_quantity = available_quantity + ?
            WHERE equipment_id = ?
        `, [
            record.quantity_affected,
            record.equipment_id
        ]);

        await connection.execute(`
            UPDATE maintenance
            SET
                maintenance_status = 'Completed',
                completion_date = CURDATE()
            WHERE maintenance_id = ?
        `, [maintenanceId]);

        await connection.commit();

        res.json({
            success: true,
            message: 'Maintenance completed and equipment quantity restored successfully.'
        });

    } catch (error) {
        await connection.rollback();
        console.error('Complete maintenance error:', error);

        res.status(500).json({
            success: false,
            message: 'Failed to complete maintenance.'
        });

    } finally {
        connection.release();
    }
};

const deleteMaintenance = async (req, res) => {
    const maintenanceId = Number(req.params.id);

    if (!Number.isInteger(maintenanceId) || maintenanceId <= 0) {
        return res.status(400).json({
            success: false,
            message: 'Invalid maintenance ID.'
        });
    }

    try {
        const [records] = await db.execute(`
            SELECT maintenance_status
            FROM maintenance
            WHERE maintenance_id = ?
        `, [maintenanceId]);

        if (records.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Maintenance record not found.'
            });
        }

        if (records[0].maintenance_status !== 'Completed') {
            return res.status(400).json({
                success: false,
                message: 'Only completed maintenance records can be deleted.'
            });
        }

        await db.execute(`
            DELETE FROM maintenance
            WHERE maintenance_id = ?
        `, [maintenanceId]);

        res.json({
            success: true,
            message: 'Maintenance history deleted successfully.'
        });

    } catch (error) {
        console.error('Delete maintenance error:', error);

        res.status(500).json({
            success: false,
            message: 'Failed to delete maintenance record.'
        });
    }
};

module.exports = {
    getMaintenanceRecords,
    getMaintenanceOptions,
    createMaintenance,
    updateMaintenance,
    completeMaintenance,
    deleteMaintenance
};
