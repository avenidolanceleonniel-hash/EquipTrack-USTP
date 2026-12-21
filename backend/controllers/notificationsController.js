const { db } = require('../config/db');

// ADMIN: Get all notifications
const getNotifications = async (req, res) => {
    try {
        const [records] = await db.execute(`
            SELECT
                n.notification_id,
                n.user_id,
                ua.username,
                ua.role,
                n.title,
                n.message,
                n.notification_type,
                n.reference_id,
                n.is_read,
                n.created_at
            FROM notifications n
            INNER JOIN user_accounts ua
                ON n.user_id = ua.user_id
            ORDER BY n.notification_id DESC
        `);

        res.json({ success: true, records });
    } catch (error) {
        console.error('Get notifications error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to load notifications.'
        });
    }
};

// ADMIN: Get active notification recipients
const getNotificationOptions = async (req, res) => {
    try {
        const [users] = await db.execute(`
            SELECT user_id, username, role
            FROM user_accounts
            WHERE is_active = 1
            ORDER BY role, username
        `);

        res.json({ success: true, users });
    } catch (error) {
        console.error('Get notification options error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to load recipient options.'
        });
    }
};

// ADMIN: Create manual notification
const createNotification = async (req, res) => {
    const userId = Number(req.body.userId);
    const title = req.body.title?.trim();
    const message = req.body.message?.trim();

    if (!Number.isInteger(userId) || userId <= 0) {
        return res.status(400).json({
            success: false,
            message: 'Please select a valid recipient.'
        });
    }

    if (!title || title.length > 150) {
        return res.status(400).json({
            success: false,
            message: 'Title is required and must not exceed 150 characters.'
        });
    }

    if (!message) {
        return res.status(400).json({
            success: false,
            message: 'Notification message is required.'
        });
    }

    try {
        const [users] = await db.execute(
            'SELECT user_id FROM user_accounts WHERE user_id = ? AND is_active = 1',
            [userId]
        );

        if (!users.length) {
            return res.status(404).json({
                success: false,
                message: 'Recipient not found or account is inactive.'
            });
        }

        await db.execute(`
            INSERT INTO notifications (user_id, title, message, is_read)
            VALUES (?, ?, ?, 0)
        `, [userId, title, message]);

        res.status(201).json({
            success: true,
            message: 'Notification created successfully.'
        });
    } catch (error) {
        console.error('Create notification error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to create notification.'
        });
    }
};

// ADMIN: Update notification status
const updateNotificationStatus = async (req, res) => {
    const notificationId = Number(req.params.id);
    const isRead = req.body.isRead;

    if (!Number.isInteger(notificationId) || notificationId <= 0) {
        return res.status(400).json({
            success: false,
            message: 'Invalid notification ID.'
        });
    }

    if (typeof isRead !== 'boolean') {
        return res.status(400).json({
            success: false,
            message: 'A valid read status is required.'
        });
    }

    try {
        const [result] = await db.execute(
            'UPDATE notifications SET is_read = ? WHERE notification_id = ?',
            [isRead ? 1 : 0, notificationId]
        );

        if (!result.affectedRows) {
            return res.status(404).json({
                success: false,
                message: 'Notification not found.'
            });
        }

        res.json({
            success: true,
            message: 'Notification status updated successfully.'
        });
    } catch (error) {
        console.error('Update notification error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to update notification status.'
        });
    }
};

// ADMIN: Delete notification
const deleteNotification = async (req, res) => {
    const notificationId = Number(req.params.id);

    if (!Number.isInteger(notificationId) || notificationId <= 0) {
        return res.status(400).json({
            success: false,
            message: 'Invalid notification ID.'
        });
    }

    try {
        const [result] = await db.execute(
            'DELETE FROM notifications WHERE notification_id = ?',
            [notificationId]
        );

        if (!result.affectedRows) {
            return res.status(404).json({
                success: false,
                message: 'Notification not found.'
            });
        }

        res.json({
            success: true,
            message: 'Notification deleted successfully.'
        });
    } catch (error) {
        console.error('Delete notification error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to delete notification.'
        });
    }
};

// STUDENT: Get only the logged-in student's notifications
const getMyNotifications = async (req, res) => {
    try {
        const userId = Number(req.user.userId);

        const [records] = await db.execute(`
            SELECT
                notification_id,
                title,
                message,
                notification_type,
                reference_id,
                is_read,
                created_at
            FROM notifications
            WHERE user_id = ?
            ORDER BY notification_id DESC
        `, [userId]);

        res.json({ success: true, records });
    } catch (error) {
        console.error('Get student notifications error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to load your notifications.'
        });
    }
};

// STUDENT: Update only their own notification status
const updateMyNotificationStatus = async (req, res) => {
    const notificationId = Number(req.params.id);
    const isRead = req.body.isRead;
    const userId = Number(req.user.userId);

    if (!Number.isInteger(notificationId) || notificationId <= 0) {
        return res.status(400).json({
            success: false,
            message: 'Invalid notification ID.'
        });
    }

    if (typeof isRead !== 'boolean') {
        return res.status(400).json({
            success: false,
            message: 'A valid read status is required.'
        });
    }

    try {
        const [result] = await db.execute(`
            UPDATE notifications
            SET is_read = ?
            WHERE notification_id = ?
              AND user_id = ?
        `, [isRead ? 1 : 0, notificationId, userId]);

        if (!result.affectedRows) {
            return res.status(404).json({
                success: false,
                message: 'Notification not found.'
            });
        }

        res.json({
            success: true,
            message: 'Notification status updated successfully.'
        });
    } catch (error) {
        console.error('Update student notification error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to update notification status.'
        });
    }
};

module.exports = {
    getNotifications,
    getNotificationOptions,
    createNotification,
    updateNotificationStatus,
    deleteNotification,
    getMyNotifications,
    updateMyNotificationStatus
};
