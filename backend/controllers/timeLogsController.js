
const { db } = require('../config/db');

const getTimeLogs = async (req, res) => {
    try {
        const [logs] = await db.execute(`
            SELECT
                tl.log_id,
                tl.request_id,
                tl.requested_at,
                tl.released_at,
                tl.returned_at,
                tl.staff_remarks,

                br.request_status,
                br.due_date,

                CONCAT(
                    s.first_name, ' ',
                    COALESCE(CONCAT(s.middle_name, ' '), ''),
                    s.last_name
                ) AS student_name,

                s.student_number,

                COALESCE(
                    NULLIF(TRIM(CONCAT(
                        COALESCE(rb.first_name, ''),
                        ' ',
                        COALESCE(rb.last_name, '')
                    )), ''),
                    ru.username
                ) AS released_by_name,

                rb.employee_number AS released_by_employee_number,

                COALESCE(
                    NULLIF(TRIM(CONCAT(
                        COALESCE(rc.first_name, ''),
                        ' ',
                        COALESCE(rc.last_name, '')
                    )), ''),
                    cu.username
                ) AS received_by_name,

                rc.employee_number AS received_by_employee_number

            FROM time_logs tl

            INNER JOIN borrowing_requests br
                ON tl.request_id = br.request_id

            INNER JOIN students s
                ON br.student_id = s.student_id

            LEFT JOIN staff rb
                ON tl.released_by = rb.staff_id

            LEFT JOIN staff rc
                ON tl.received_by = rc.staff_id

            LEFT JOIN user_accounts ru
                ON tl.released_by_user_id = ru.user_id

            LEFT JOIN user_accounts cu
                ON tl.received_by_user_id = cu.user_id

            ORDER BY tl.log_id DESC
        `);

        res.json({
            success: true,
            logs
        });

    } catch (error) {
        console.error('Get time logs error:', error);

        res.status(500).json({
            success: false,
            message: 'Failed to load time logs.'
        });
    }
};

// Delete a history record
const deleteTimeLog = async (req, res) => {
    try {
        const logId = Number(req.params.id);

        if (!Number.isInteger(logId) || logId <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Invalid history record ID.'
            });
        }

        const [result] = await db.execute(
            'DELETE FROM time_logs WHERE log_id = ?',
            [logId]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                message: 'History record not found.'
            });
        }

        res.json({
            success: true,
            message: 'History record deleted successfully.'
        });

    } catch (error) {
        console.error('Delete time log error:', error);

        res.status(500).json({
            success: false,
            message: 'Failed to delete history record.'
        });
    }
};

module.exports = {
    getTimeLogs,
    deleteTimeLog
};
