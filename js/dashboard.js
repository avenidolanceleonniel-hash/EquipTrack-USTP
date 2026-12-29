document.addEventListener('DOMContentLoaded', () => {
    loadDashboardData();
});

async function loadDashboardData() {
    const token = sessionStorage.getItem('equiptrack_token');

    if (!token) {
        console.error('Authentication token not found.');
        showDashboardError();
        return;
    }

    try {
        const response = await fetch(
            `${window.EQUIPTRACK_API_BASE}/dashboard`,
            {
                method: 'GET',
                headers: {
                    Authorization: `Bearer ${token}`
                }
            }
        );

        const data = await response.json();

        if (!response.ok || !data.success) {
            throw new Error(data.message || 'Failed to load dashboard.');
        }

        updateStatistics(data.statistics);
        updateRecentActivities(data.recentActivities);

    } catch (error) {
        console.error('Dashboard loading error:', error);
        showDashboardError();
    }
}

function updateStatistics(statistics) {
    document.getElementById('totalEquipment').textContent =
        statistics.totalEquipment ?? 0;

    document.getElementById('availableEquipment').textContent =
        statistics.available ?? 0;

    document.getElementById('borrowedEquipment').textContent =
        statistics.borrowed ?? 0;

    document.getElementById('pendingRequests').textContent =
        statistics.pendingRequests ?? 0;
}

function escapeHTML(value) {
    return String(value ?? '').replace(/[&<>"']/g, character => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    })[character]);
}

function formatRequestDate(value) {
    if (!value) return '—';

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return '—';

    return date.toLocaleDateString('en-US', {
        month: 'short',
        day: '2-digit',
        year: 'numeric'
    });
}

function updateRecentActivities(activities) {
    const tableBody = document.getElementById('recentActivitiesBody');

    if (!tableBody) return;

    if (!activities || activities.length === 0) {
        tableBody.innerHTML = `
            <tr>
                <td colspan="5" style="text-align: center;">
                    No recent activities found.
                </td>
            </tr>
        `;
        return;
    }

    tableBody.innerHTML = activities.map(activity => {
        const requestId = `REQ-${String(activity.request_id).padStart(3, '0')}`;
        const status = String(activity.request_status || 'Unknown');
        const statusClass = status.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

        return `
            <tr>
                <td>${escapeHTML(requestId)}</td>
                <td>${escapeHTML(activity.student_name)}</td>
                <td>${escapeHTML(activity.equipment_names)}</td>
                <td>${escapeHTML(formatRequestDate(activity.request_date))}</td>
                <td>
                    <span class="status ${escapeHTML(statusClass)}">
                        ${escapeHTML(status)}
                    </span>
                </td>
            </tr>
        `;
    }).join('');
}

function showDashboardError() {
    ['totalEquipment', 'availableEquipment', 'borrowedEquipment', 'pendingRequests']
        .forEach(id => {
            const element = document.getElementById(id);
            if (element) element.textContent = '—';
        });

    const tableBody = document.getElementById('recentActivitiesBody');

    if (tableBody) {
        tableBody.innerHTML = `
            <tr>
                <td colspan="5" style="text-align: center;">
                    Unable to load dashboard data. Please refresh the page.
                </td>
            </tr>
        `;
    }
}
