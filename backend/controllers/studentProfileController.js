const { db } = require('../config/db');

const getMyProfile = async (req, res) => {
    try {
        const studentId = Number(req.user.studentId);

        if (!studentId) {
            return res.status(403).json({
                success: false,
                message: 'Your account is not linked to a student record.'
            });
        }

        const [rows] = await db.execute(`
            SELECT
                student_id,
                student_number,
                first_name,
                middle_name,
                last_name,
                course,
                year_level,
                section,
                email,
                contact_number,
                created_at
            FROM students
            WHERE student_id = ?
            LIMIT 1
        `, [studentId]);

        if (rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Student profile not found.'
            });
        }

        return res.json({
            success: true,
            profile: rows[0]
        });

    } catch (error) {
        console.error('Get student profile error:', error);

        return res.status(500).json({
            success: false,
            message: 'Unable to load student profile.'
        });
    }
};

module.exports = {
    getMyProfile
};

