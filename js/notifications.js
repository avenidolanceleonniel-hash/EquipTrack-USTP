document.addEventListener('DOMContentLoaded', () => {
    const ADMIN_API = `${window.EQUIPTRACK_API_BASE}/notifications`;
    const storedUser = JSON.parse(sessionStorage.getItem('equiptrack_user') || '{}');
    const isAdmin = storedUser.role === 'Admin';
    const API = isAdmin ? ADMIN_API : `${ADMIN_API}/mine`;

    const body = document.getElementById('notificationsBody');
    const search = document.getElementById('tableSearch');
    const count = document.getElementById('recordCount');
    const createButton = document.getElementById('primaryAction');

    const eyebrow = document.getElementById('notificationEyebrow');
    const description = document.getElementById('notificationDescription');

    if (!isAdmin) {
        createButton.style.display = 'none';

        if (eyebrow) eyebrow.textContent = 'STAFF WORKSPACE';
        if (description) {
            description.textContent =
                'View transaction updates and notifications assigned to your account.';
        }
    } else {
        if (eyebrow) eyebrow.textContent = 'SYSTEM OVERSIGHT';
        if (description) {
            description.textContent =
                'Review system notifications and send notices to EquipTrack accounts.';
        }
    }

    let notifications = [];
    let users = [];

    function getToken() {
        return sessionStorage.getItem('equiptrack_token');
    }

    async function apiRequest(url, options = {}) {
        const token = getToken();

        if (!token) {
            throw new Error('Your login session was not found. Please log in again.');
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
            throw new Error(result.message || result.error || `Request failed (${response.status}).`);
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
        if (!value) return '�';
        const date = new Date(value);
        return Number.isNaN(date.getTime())
            ? '�'
            : date.toLocaleString();
    }

    function showMessage(message) {
        alert(message);
    }

    async function loadNotifications() {
        body.innerHTML = '<tr><td colspan="5" style="text-align:center;padding:30px;">Loading notifications...</td></tr>';

        try {
            const result = await apiRequest(API);
            notifications = result.records || result.notifications || [];
            renderNotifications();
        } catch (error) {
            body.innerHTML = `<tr><td colspan="5" style="text-align:center;padding:30px;">${escapeHTML(error.message)}</td></tr>`;
            count.textContent = 'Unable to load records';
        }
    }

    async function loadUsers() {
        const result = await apiRequest(`${API}/options`);
        users = result.users || [];
    }

    function renderNotifications() {
        const term = search.value.trim().toLowerCase();

        const filtered = notifications.filter(item => {
            const text = [
                item.username,
                item.role,
                item.title,
                item.message,
                item.notification_type,
                item.is_read ? 'read' : 'unread',
                item.created_at
            ].join(' ').toLowerCase();

            return text.includes(term);
        });

        count.textContent = `${filtered.length} of ${notifications.length} notification(s)`;

        if (!filtered.length) {
            body.innerHTML = '<tr><td colspan="5" style="text-align:center;padding:30px;">No notifications found.</td></tr>';
            return;
        }

        body.innerHTML = filtered.map(item => {
            const isRead = Number(item.is_read) === 1;

            return `
                <tr>
                    <td>${escapeHTML(formatDate(item.created_at))}</td>
                    <td>
                        <strong>${isAdmin ? escapeHTML(item.username || 'Unknown account') : 'You'}</strong>
                        <br><small>${isAdmin ? escapeHTML(item.role || '') : 'Staff account'}</small>
                    </td>
                    <td>
                        <strong>${escapeHTML(item.title)}</strong>
                        <br><small>${escapeHTML(item.message)}</small>
                        ${item.notification_type
                            ? `<br><small class="notification-type">${escapeHTML(item.notification_type.replace(/_/g, ' '))}</small>`
                            : ''}
                    </td>
                    <td>
                        <span class="status-badge">${isRead ? 'Read' : 'Unread'}</span>
                    </td>
                    <td>
                        <button class="btn btn-secondary notification-status"
                            data-id="${Number(item.notification_id)}"
                            data-read="${isRead ? '1' : '0'}"
                            title="${isRead ? 'Mark as unread' : 'Mark as read'}">
                            <i class="fa-solid ${isRead ? 'fa-envelope' : 'fa-envelope-open'}"></i>
                        </button>
                        ${isAdmin ? `<button class="btn btn-danger notification-delete"
                            data-id="${Number(item.notification_id)}"
                            title="Delete notification">
                            <i class="fa-solid fa-trash"></i>
                        </button>` : ''}
                    </td>
                </tr>
            `;
        }).join('');
    }

    function openCreateModal() {
        const existing = document.getElementById('notificationModal');
        if (existing) existing.remove();

        const overlay = document.createElement('div');
        overlay.id = 'notificationModal';

        overlay.innerHTML = `
            <div class="notification-modal">
                <div class="notification-modal-header">
                    <div>
                        <h2>Create Notice</h2>
                        <p>Send a notification to an EquipTrack account.</p>
                    </div>
                    <button type="button" class="notification-close" aria-label="Close">&times;</button>
                </div>

                <form id="notificationForm">
                    <label for="noticeRecipient">Recipient</label>
                    <select id="noticeRecipient" required>
                        <option value="">Select recipient</option>
                        ${users.map(user => `
                            <option value="${Number(user.user_id)}">
                                ${escapeHTML(user.username)} (${escapeHTML(user.role)})
                            </option>
                        `).join('')}
                    </select>

                    <label for="noticeTitle">Title</label>
                    <input id="noticeTitle" type="text" maxlength="150"
                        placeholder="Enter notification title" required>

                    <label for="noticeMessage">Message</label>
                    <textarea id="noticeMessage" rows="5"
                        placeholder="Write your notification..." required></textarea>

                    <div class="notification-modal-actions">
                        <button type="button" class="btn btn-secondary notification-cancel">Cancel</button>
                        <button type="submit" class="btn btn-primary" id="saveNoticeButton">
                            <i class="fa-solid fa-paper-plane"></i> Send Notice
                        </button>
                    </div>
                </form>
            </div>
        `;

        document.body.appendChild(overlay);

        overlay.querySelector('.notification-close').addEventListener('click', () => overlay.remove());
        overlay.querySelector('.notification-cancel').addEventListener('click', () => overlay.remove());

        overlay.addEventListener('click', event => {
            if (event.target === overlay) overlay.remove();
        });

        overlay.querySelector('#notificationForm').addEventListener('submit', async event => {
            event.preventDefault();

            const button = document.getElementById('saveNoticeButton');
            button.disabled = true;
            button.textContent = 'Sending...';

            try {
                await apiRequest(API, {
                    method: 'POST',
                    body: JSON.stringify({
                        userId: Number(document.getElementById('noticeRecipient').value),
                        title: document.getElementById('noticeTitle').value.trim(),
                        message: document.getElementById('noticeMessage').value.trim()
                    })
                });

                overlay.remove();
                showMessage('Notification created successfully.');
                await loadNotifications();
            } catch (error) {
                showMessage(error.message);
                button.disabled = false;
                button.innerHTML = '<i class="fa-solid fa-paper-plane"></i> Send Notice';
            }
        });
    }

    createButton.addEventListener('click', async () => {
        if (!isAdmin) return;
        try {
            await loadUsers();

            if (!users.length) {
                showMessage('No active user accounts were found.');
                return;
            }

            openCreateModal();
        } catch (error) {
            showMessage(error.message);
        }
    });

    search.addEventListener('input', renderNotifications);

    body.addEventListener('click', async event => {
        const statusButton = event.target.closest('.notification-status');
        const deleteButton = event.target.closest('.notification-delete');

        if (statusButton) {
            const id = Number(statusButton.dataset.id);
            const currentlyRead = statusButton.dataset.read === '1';

            try {
                await apiRequest(`${API}/${id}/status`, {
                    method: 'PATCH',
                    body: JSON.stringify({ isRead: !currentlyRead })
                });

                await loadNotifications();
            } catch (error) {
                showMessage(error.message);
            }
        }

        if (deleteButton && isAdmin) {
            const id = Number(deleteButton.dataset.id);

            if (!confirm('Are you sure you want to delete this notification?')) return;

            try {
                await apiRequest(`${API}/${id}`, { method: 'DELETE' });
                await loadNotifications();
            } catch (error) {
                showMessage(error.message);
            }
        }
    });

    // Modal styling
    const style = document.createElement('style');
    style.textContent = `
        #notificationModal {
            position: fixed;
            inset: 0;
            z-index: 9999;
            background: rgba(0,0,0,.65);
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 18px;
        }

        .notification-modal {
            width: 100%;
            max-width: 580px;
            max-height: 90vh;
            overflow-y: auto;
            padding: 25px;
            border-radius: 14px;
            background: var(--card-bg, #1e293b);
            color: var(--text-color, #fff);
            box-shadow: 0 20px 60px rgba(0,0,0,.35);
        }

        .notification-modal-header {
            display: flex;
            justify-content: space-between;
            align-items: flex-start;
            gap: 15px;
            margin-bottom: 22px;
        }

        .notification-modal-header h2 {
            margin: 0 0 6px;
        }

        .notification-modal-header p {
            margin: 0;
            opacity: .7;
        }

        .notification-close {
            border: 0;
            background: transparent;
            color: inherit;
            font-size: 28px;
            cursor: pointer;
        }

        .notification-modal label {
            display: block;
            margin: 15px 0 7px;
            font-weight: 600;
        }

        .notification-modal input,
        .notification-modal select,
        .notification-modal textarea {
            width: 100%;
            padding: 11px 12px;
            border: 1px solid rgba(148,163,184,.35);
            border-radius: 8px;
            background: var(--input-bg, #0f172a);
            color: inherit;
            font: inherit;
            box-sizing: border-box;
        }

        .notification-modal textarea {
            resize: vertical;
        }

        .notification-modal-actions {
            display: flex;
            justify-content: flex-end;
            gap: 10px;
            margin-top: 22px;
        }

        .notification-modal button:disabled {
            opacity: .6;
            cursor: wait;
        }

        .notification-status,
        .notification-delete {
            margin: 2px;
            cursor: pointer;
        }

        @media (max-width: 520px) {
            .notification-modal {
                padding: 18px;
            }

            .notification-modal-actions {
                flex-direction: column-reverse;
            }

            .notification-modal-actions button {
                width: 100%;
            }
        }
    `;
    document.head.appendChild(style);

    loadNotifications();
});

