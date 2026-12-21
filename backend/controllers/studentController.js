
const { db } = require('../config/db');

const getStudents = async (req, res) => {
    try {
        const [students] = await db.execute(`
            SELECT student_id, student_number, first_name, middle_name,
                   last_name, course, year_level, section, email, contact_number
            FROM students
            ORDER BY student_id DESC
        `);

        res.json({ success: true, students });
    } catch (error) {
        console.error('Get students error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to load students.'
        });
    }
};

const addStudent = async (req, res) => {
    try {
        const {
            student_number, first_name, middle_name, last_name,
            course, year_level, section, email, contact_number
        } = req.body;

        if (!student_number?.trim() || !first_name?.trim() ||
            !last_name?.trim()) {
            return res.status(400).json({
                success: false,
                message: 'Student number, first name, and last name are required.'
            });
        }

        const [result] = await db.execute(`
            INSERT INTO students
            (student_number, first_name, middle_name, last_name,
             course, year_level, section, email, contact_number)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, [
            student_number.trim(),
            first_name.trim(),
            middle_name?.trim() || null,
            last_name.trim(),
            course?.trim() || null,
            year_level?.trim() || null,
            section?.trim() || null,
            email?.trim() || null,
            contact_number?.trim() || null
        ]);

        res.status(201).json({
            success: true,
            message: 'Student added successfully.',
            studentId: result.insertId
        });
    } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({
                success: false,
                message: 'That student number already exists.'
            });
        }

        console.error('Add student error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to add student.'
        });
    }
};

const updateStudent = async (req, res) => {
    try {
        const studentId = Number(req.params.id);
        const {
            student_number, first_name, middle_name, last_name,
            course, year_level, section, email, contact_number
        } = req.body;

        if (!Number.isInteger(studentId) || studentId <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Invalid student ID.'
            });
        }

        if (!student_number?.trim() || !first_name?.trim() ||
            !last_name?.trim()) {
            return res.status(400).json({
                success: false,
                message: 'Student number, first name, and last name are required.'
            });
        }

        const [result] = await db.execute(`
            UPDATE students SET
                student_number = ?, first_name = ?, middle_name = ?,
                last_name = ?, course = ?, year_level = ?, section = ?,
                email = ?, contact_number = ?
            WHERE student_id = ?
        `, [
            student_number.trim(),
            first_name.trim(),
            middle_name?.trim() || null,
            last_name.trim(),
            course?.trim() || null,
            year_level?.trim() || null,
            section?.trim() || null,
            email?.trim() || null,
            contact_number?.trim() || null,
            studentId
        ]);

        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                message: 'Student not found.'
            });
        }

        res.json({
            success: true,
            message: 'Student updated successfully.'
        });
    } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({
                success: false,
                message: 'That student number already exists.'
            });
        }

        console.error('Update student error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to update student.'
        });
    }
};

const deleteStudent = async (req, res) => {
    try {
        const studentId = Number(req.params.id);

        if (!Number.isInteger(studentId) || studentId <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Invalid student ID.'
            });
        }

        const [result] = await db.execute(
            'DELETE FROM students WHERE student_id = ?',
            [studentId]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                message: 'Student not found.'
            });
        }

        res.json({
            success: true,
            message: 'Student deleted successfully.'
        });
    } catch (error) {
        if (error.code === 'ER_ROW_IS_REFERENCED_2') {
            return res.status(409).json({
                success: false,
                message: 'This student has linked account or borrowing records and cannot be deleted.'
            });
        }

        console.error('Delete student error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to delete student.'
        });
    }
};

module.exports = {
    getStudents,
    addStudent,
    updateStudent,
    deleteStudent
};
