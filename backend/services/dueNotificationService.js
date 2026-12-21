const { db } = require('../config/db');

function getManilaDate() {
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Manila',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    }).formatToParts(new Date());

    const values = {};
    for (const part of parts) {
        values[part.type] = part.value;
    }

    return `${values.year}-${values.month}-${values.day}`;
}

function addDays(dateString, days) {
    const date = new Date(`${dateString}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
}

async function checkDueNotifications() {
    const today = getManilaDate();
    const tomorrow = addDays(today, 1);

    const [requests] = await db.execute(`
        SELECT
            br.request_id,
            DATE_FORMAT(br.due_date, '%Y-%m-%d') AS due_date,
            ua.user_id
        FROM borrowing_requests br
        INNER JOIN user_accounts ua
            ON ua.student_id = br.student_id
            AND ua.role = 'Student'
            AND ua.is_active = 1
        WHERE br.request_status IN ('Released', 'Partially Returned')
          AND EXISTS (
              SELECT 1
              FROM borrowing_details bd
              WHERE bd.request_id = br.request_id
                AND bd.quantity_released > bd.quantity_returned
          )
          AND br.due_date <= ?
    `, [tomorrow]);

    let created = 0;

    for (const request of requests) {
        let notificationType;
        let title;
        let message;

        if (request.due_date === tomorrow) {
            notificationType = 'DUE_TOMORROW';
            title = 'Equipment Due Tomorrow';
            message = `Your equipment under borrowing request REQ-${String(request.request_id).padStart(3, '0')} is due tomorrow (${request.due_date}). Please return the outstanding equipment on time.`;
        } else if (request.due_date === today) {
            notificationType = 'DUE_TODAY';
            title = 'Equipment Due Today';
            message = `Your equipment under borrowing request REQ-${String(request.request_id).padStart(3, '0')} is due today (${request.due_date}). Please return the outstanding equipment today.`;
        } else if (request.due_date < today) {
            notificationType = 'OVERDUE';
            title = 'Equipment Overdue';
            message = `Your equipment under borrowing request REQ-${String(request.request_id).padStart(3, '0')} was due on ${request.due_date} and is still outstanding. Please return it as soon as possible.`;
        } else {
            continue;
        }

        const [result] = await db.execute(`
            INSERT IGNORE INTO notifications (
                user_id,
                title,
                message,
                notification_type,
                reference_id,
                is_read
            )
            VALUES (?, ?, ?, ?, ?, 0)
        `, [
            request.user_id,
            title,
            message,
            notificationType,
            request.request_id
        ]);

        if (result.affectedRows > 0) {
            created++;
        }
    }

    console.log(
        `[Notifications] Due reminder check completed. New notifications: ${created}`
    );

    return created;
}

function startDueNotificationScheduler() {
    const runCheck = async () => {
        try {
            await checkDueNotifications();
        } catch (error) {
            console.error(
                '[Notifications] Automatic due reminder check failed:',
                error.message
            );
        }
    };

    runCheck();

    // Recheck every hour. The database unique index prevents duplicates.
    setInterval(runCheck, 60 * 60 * 1000);

    console.log('[Notifications] Automatic due reminder scheduler started.');
}

module.exports = {
    checkDueNotifications,
    startDueNotificationScheduler
};
