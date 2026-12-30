document.addEventListener('DOMContentLoaded', () => {
    const API = `${window.EQUIPTRACK_API_BASE}/notifications`;

    const list = document.getElementById('notificationList');
    const search = document.getElementById('notificationSearch');
    const totalElement = document.getElementById('totalNotifications');
    const unreadElement = document.getElementById('unreadNotifications');
    const countElement = document.getElementById('notificationCount');

    let notifications = [];

    function getToken() {
        return sessionStorage.getItem('equiptrack_token');
    }

    async function apiRequest(url, options = {}) {
        const token = getToken();

        if (!token) {
            throw new Error('Login session not found. Please log in again.');
        }

        const response = await fetch(url, {
            ...options,
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
                ...(options.headers || {})
            }
        });

        let result = {};

        try {
            result = await response.json();
        } catch (_) {
            result = {};
        }

        if (!response.ok) {
            throw new Error(
                result.message || `Request failed (${response.status}).`
            );
        }

        return result;
    }

    function escapeHTML(value) {
        return String(value ?? '').replace(/[&<>"']/g, character => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#039;'
        })[character]);
    }

    function formatDate(value) {
        if (!value) return 'Date unavailable';

        const date = new Date(value);

        return Number.isNaN(date.getTime())
            ? 'Date unavailable'
            : date.toLocaleString();
    }

    function getNotificationType(type) {
        const types = {
            DUE_TOMORROW: 'Due Tomorrow',
            DUE_TODAY: 'Due Today',
            OVERDUE: 'Overdue',
            RETURNED: 'Return Confirmation',
            REQUEST_APPROVED: 'Request Approved',
            REQUEST_REJECTED: 'Request Rejected',
            EQUIPMENT_RELEASED: 'Equipment Released',
            EQUIPMENT_RETURNED: 'Equipment Returned',
            PAYMENT_RECORDED: 'Payment Recorded'
        };

        return types[type] || 'General Notice';
    }

    function getNotificationIcon(type) {
        const icons = {
            DUE_TOMORROW: 'fa-calendar-days',
            DUE_TODAY: 'fa-calendar-check',
            OVERDUE: 'fa-triangle-exclamation',
            RETURNED: 'fa-circle-check',
            REQUEST_APPROVED: 'fa-thumbs-up',
            REQUEST_REJECTED: 'fa-circle-xmark',
            EQUIPMENT_RELEASED: 'fa-box-open',
            EQUIPMENT_RETURNED: 'fa-box',
            PAYMENT_RECORDED: 'fa-money-bill-wave'
        };

        return icons[type] || 'fa-bell';
    }

    function updateSummary() {
        totalElement.textContent = notifications.length;

        unreadElement.textContent = notifications.filter(
            item => Number(item.is_read) !== 1
        ).length;
    }

    function renderNotifications() {
        const term = search.value.trim().toLowerCase();

        const filtered = notifications.filter(item => {
            const text = [
                item.title,
                item.message,
                item.notification_type,
                item.created_at,
                Number(item.is_read) === 1 ? 'read' : 'unread'
            ].join(' ').toLowerCase();

            return text.includes(term);
        });

        countElement.textContent =
            `${filtered.length} of ${notifications.length} notification(s)`;

        updateSummary();

        if (!filtered.length) {
            list.innerHTML = `
                <div class="notification-empty">
                    <i class="fa-solid fa-bell-slash"></i>
                    <h3>No notifications found</h3>
                    <p class="muted">Your notifications will appear here.</p>
                </div>
            `;
            return;
        }

        list.innerHTML = filtered.map(item => {
            const isRead = Number(item.is_read) === 1;
            const id = Number(item.notification_id);
            const type = getNotificationType(item.notification_type);
            const icon = getNotificationIcon(item.notification_type);

            return `
                <article class="student-notification ${isRead ? '' : 'unread'}">

                    <div class="student-notification-icon">
                        <i class="fa-solid ${icon}"></i>
                    </div>

                    <div class="student-notification-content">
                        <h3>${escapeHTML(item.title)}</h3>

                        <p>${escapeHTML(item.message)}</p>

                        <div class="student-notification-meta">
                            <span>
                                <i class="fa-regular fa-clock"></i>
                                ${escapeHTML(formatDate(item.created_at))}
                            </span>

                            <span class="notification-label">
                                ${escapeHTML(type)}
                            </span>

                            <span class="notification-label">
                                ${isRead ? 'Read' : 'Unread'}
                            </span>
                        </div>
                    </div>

                    <div class="notification-actions">
                        <button
                            type="button"
                            class="btn btn-secondary notification-toggle"
                            data-id="${id}"
                            data-read="${isRead ? '1' : '0'}"
                        >
                            <i class="fa-solid ${isRead ? 'fa-envelope' : 'fa-envelope-open'}"></i>
                            ${isRead ? 'Mark Unread' : 'Mark Read'}
                        </button>
                    </div>

                </article>
            `;
        }).join('');
    }

    async function loadNotifications() {
        list.innerHTML = `
            <div class="notification-empty">
                <i class="fa-solid fa-spinner fa-spin"></i>
                <p>Loading your notifications...</p>
            </div>
        `;

        try {
            const result = await apiRequest(`${API}/mine`);

            notifications = Array.isArray(result.records)
                ? result.records
                : [];

            renderNotifications();

        } catch (error) {
            list.innerHTML = `
                <div class="notification-empty">
                    <i class="fa-solid fa-circle-exclamation"></i>
                    <h3>Unable to load notifications</h3>
                    <p>${escapeHTML(error.message)}</p>
                </div>
            `;

            countElement.textContent = 'Unable to load notifications';
        }
    }

    search.addEventListener('input', renderNotifications);

    list.addEventListener('click', async event => {
        const button = event.target.closest('.notification-toggle');

        if (!button) return;

        const id = Number(button.dataset.id);
        const currentlyRead = button.dataset.read === '1';

        button.disabled = true;

        try {
            await apiRequest(`${API}/mine/${id}/status`, {
                method: 'PATCH',
                body: JSON.stringify({
                    isRead: !currentlyRead
                })
            });

            const notification = notifications.find(
                item => Number(item.notification_id) === id
            );

            if (notification) {
                notification.is_read = !currentlyRead ? 1 : 0;
            }

            renderNotifications();

        } catch (error) {
            alert(error.message);
            button.disabled = false;
        }
    });

    loadNotifications();
});
