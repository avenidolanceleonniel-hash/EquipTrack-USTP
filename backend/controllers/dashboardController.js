const { db } = require('../config/db');

const getDashboardData = async (req, res) => {
    try {
        const [
            [equipmentStats],
            [borrowingStats],
            [pendingStats],
            [recentActivities]
        ] = await Promise.all([
            db.execute(`
                SELECT
                    COALESCE(SUM(total_quantity), 0) AS totalEquipment,
                    COALESCE(SUM(available_quantity), 0) AS available
                FROM equipment
            `),

            db.execute(`
                SELECT
                    COALESCE(
                        SUM(
                            GREATEST(
                                COALESCE(quantity_released, 0) - COALESCE(quantity_returned, 0),
                                0
                            )
                        ),
                        0
                    ) AS borrowed
                FROM borrowing_details
            `),

            db.execute(`
                SELECT COUNT(*) AS pendingRequests
                FROM borrowing_requests
                WHERE request_status = 'Pending'
            `),

            db.execute(`
                SELECT
                    br.request_id,
                    CONCAT(
                        s.first_name, ' ',
                        COALESCE(CONCAT(s.middle_name, ' '), ''),
                        s.last_name
                    ) AS student_name,
                    COALESCE(
                        GROUP_CONCAT(
                            DISTINCT e.equipment_name
                            ORDER BY e.equipment_name
                            SEPARATOR ', '
                        ),
                        'No equipment'
                    ) AS equipment_names,
                    COALESCE(br.requested_date, br.created_at) AS request_date,
                    br.request_status
                FROM borrowing_requests br
                INNER JOIN students s
                    ON br.student_id = s.student_id
                LEFT JOIN borrowing_details bd
                    ON br.request_id = bd.request_id
                LEFT JOIN equipment e
                    ON bd.equipment_id = e.equipment_id
                GROUP BY
                    br.request_id,
                    s.first_name,
                    s.middle_name,
                    s.last_name,
                    br.requested_date,
                    br.created_at,
                    br.request_status
                ORDER BY br.created_at DESC, br.request_id DESC
                LIMIT 5
            `)
        ]);

        res.json({
            success: true,
            statistics: {
                totalEquipment: Number(equipmentStats[0].totalEquipment),
                available: Number(equipmentStats[0].available),
                borrowed: Number(borrowingStats[0].borrowed),
                pendingRequests: Number(pendingStats[0].pendingRequests)
            },
            recentActivities
        });

    } catch (error) {
        console.error('Get dashboard data error:', error);

        res.status(500).json({
            success: false,
            message: 'Failed to load dashboard data.'
        });
    }
};

module.exports = {
    getDashboardData
};
