
document.addEventListener('DOMContentLoaded', () => {
    const API_URL = `${window.EQUIPTRACK_API_BASE}/time-logs`;

    const tableBody = document.getElementById('timeLogsTableBody');
    const searchInput = document.getElementById('tableSearch');
    const recordCount = document.getElementById('recordCount');
    const refreshButton = document.getElementById('refreshRecords');
    const exportButton = document.getElementById('exportLogs');

    let logs = [];

    const getToken = () => sessionStorage.getItem('equiptrack_token');

    async function apiRequest(url) {
        const response = await fetch(url, {
            headers: {
                Authorization: `Bearer ${getToken()}`
            }
        });

        const data = await response.json();

        if (!response.ok || !data.success) {
            throw new Error(data.message || 'Unable to load time logs.');
        }

        return data;
    }

    function escapeHTML(value) {
        return String(value ?? '').replace(/[&<>"']/g, char => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#039;'
        })[char]);
    }

    function formatDateTime(value) {
        if (!value) return '—';

        // MySQL DATETIME values have no timezone. Display their stored
        // wall-clock time directly instead of applying a browser timezone.
        const normalized = String(value).replace('T', ' ').replace('Z', '');
        const match = normalized.match(
            /^(\d{4})-(\d{2})-(\d{2})[ ](\d{2}):(\d{2})(?::(\d{2}))?/
        );

        if (!match) return escapeHTML(value);

        const [, year, month, day, hour, minute] = match;
        const date = new Date(
            Number(year),
            Number(month) - 1,
            Number(day),
            Number(hour),
            Number(minute)
        );

        return date.toLocaleString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
            hour: 'numeric',
            minute: '2-digit'
        });
    }

    function staffDisplay(name, employeeNumber) {
        if (!name || !name.trim()) return '—';

        return `
            <strong>${escapeHTML(name)}</strong>
            ${employeeNumber
                ? `<small class="muted" style="display:block">${escapeHTML(employeeNumber)}</small>`
                : ''}
        `;
    }

    function renderLogs() {
        const search = searchInput.value.toLowerCase().trim();

        const filtered = logs.filter(log => {
            const requestId =
                `REQ-${String(log.request_id).padStart(3, '0')}`;

            return [
                log.log_id,
                requestId,
                log.student_name,
                log.student_number,
                log.released_by_name,
                log.released_by_employee_number,
                log.received_by_name,
                log.received_by_employee_number,
                log.staff_remarks,
                log.request_status
            ].join(' ').toLowerCase().includes(search);
        });

        recordCount.textContent = `${filtered.length} record(s)`;

        if (filtered.length === 0) {
            tableBody.innerHTML = `
                <tr>
                    <td colspan="9">No time logs found.</td>
                </tr>
            `;
            return;
        }

        tableBody.innerHTML = filtered.map(log => {
            const requestId =
                `REQ-${String(log.request_id).padStart(3, '0')}`;

            return `
                <tr>
                    <td><strong>LOG-${String(log.log_id).padStart(3, '0')}</strong></td>

                    <td><strong>${requestId}</strong></td>

                    <td>
                        <strong>${escapeHTML(log.student_name)}</strong>
                        <small class="muted" style="display:block">
                            ${escapeHTML(log.student_number)}
                        </small>
                    </td>

                    <td>${formatDateTime(log.requested_at)}</td>

                    <td>${formatDateTime(log.released_at)}</td>

                    <td>${staffDisplay(
                        log.released_by_name,
                        log.released_by_employee_number
                    )}</td>

                    <td>${formatDateTime(log.returned_at)}</td>

                    <td>${staffDisplay(
                        log.received_by_name,
                        log.received_by_employee_number
                    )}</td>

                    <td>${escapeHTML(log.staff_remarks || '—')}</td>
                </tr>
            `;
        }).join('');
    }

    async function loadLogs() {
        tableBody.innerHTML = `
            <tr>
                <td colspan="9">Loading time logs...</td>
            </tr>
        `;

        try {
            const data = await apiRequest(API_URL);

            logs = data.logs || [];
            renderLogs();

        } catch (error) {
            console.error('Time logs error:', error);

            tableBody.innerHTML = `
                <tr>
                    <td colspan="9">${escapeHTML(error.message)}</td>
                </tr>
            `;

            recordCount.textContent = 'Unable to load records';
        }
    }

    function exportCSV() {
        if (logs.length === 0) {
            alert('There are no time logs to export.');
            return;
        }

        const headers = [
            'Log ID',
            'Request ID',
            'Student Name',
            'Student Number',
            'Requested At',
            'Released At',
            'Released By',
            'Released By Employee Number',
            'Returned At',
            'Received By',
            'Received By Employee Number',
            'Staff Remarks',
            'Request Status'
        ];

        const rows = logs.map(log => [
            log.log_id,
            `REQ-${String(log.request_id).padStart(3, '0')}`,
            log.student_name,
            log.student_number,
            log.requested_at,
            log.released_at,
            log.released_by_name,
            log.released_by_employee_number,
            log.returned_at,
            log.received_by_name,
            log.received_by_employee_number,
            log.staff_remarks,
            log.request_status
        ]);

        const escapeCSV = value => {
            let text = String(value ?? '');

            // Prevent spreadsheet formula execution from imported text.
            if (/^[\s]*[=+\-@]/.test(text)) {
                text = `'${text}`;
            }

            return `"${text.replace(/"/g, '""')}"`;
        };

        const csv = [
            headers.map(escapeCSV).join(','),
            ...rows.map(row => row.map(escapeCSV).join(','))
        ].join('\r\n');

        const blob = new Blob(
            ['\uFEFF' + csv],
            { type: 'text/csv;charset=utf-8;' }
        );

        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');

        link.href = url;
        link.download = `EquipTrack_Time_Logs_${new Date()
            .toISOString().slice(0, 10)}.csv`;

        document.body.appendChild(link);
        link.click();
        link.remove();

        URL.revokeObjectURL(url);
    }

    searchInput.addEventListener('input', renderLogs);
    refreshButton.addEventListener('click', loadLogs);
    exportButton.addEventListener('click', exportCSV);

    loadLogs();
});
