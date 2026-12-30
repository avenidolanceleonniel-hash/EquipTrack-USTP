document.addEventListener('DOMContentLoaded', () => {
    const API = `${window.EQUIPTRACK_API_BASE}/student`;

    const list = document.getElementById('requestList');
    const search = document.getElementById('requestSearch');
    const totalElement = document.getElementById('totalRequests');
    const pendingElement = document.getElementById('pendingRequests');
    const completedElement = document.getElementById('completedRequests');
    const countElement = document.getElementById('requestCount');

    let requests = [];

    function getToken() {
        return sessionStorage.getItem('equiptrack_token');
    }

    async function apiRequest(url) {
        const token = getToken();

        if (!token) {
            throw new Error('Login session not found. Please log in again.');
        }

        const response = await fetch(url, {
            headers: { Authorization: `Bearer ${token}` }
        });

        let result = {};

        try {
            result = await response.json();
        } catch (_) {
            result = {};
        }

        if (!response.ok) {
            throw new Error(result.message || `Request failed (${response.status}).`);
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
        if (!value) return 'Not available';

        const date = new Date(value);

        return Number.isNaN(date.getTime())
            ? 'Not available'
            : date.toLocaleDateString('en-PH', {
                year: 'numeric',
                month: 'short',
                day: 'numeric'
            });
    }

    function formatDateTime(value) {
        if (!value) return null;

        const date = new Date(value);

        return Number.isNaN(date.getTime())
            ? null
            : date.toLocaleString('en-PH', {
                year: 'numeric',
                month: 'short',
                day: 'numeric',
                hour: 'numeric',
                minute: '2-digit'
            });
    }

    function getStatusClass(status) {
        return `status-${String(status || 'unknown')
            .toLowerCase()
            .replace(/\s+/g, '-')}`;
    }

    function updateSummary() {
        totalElement.textContent = requests.length;

        pendingElement.textContent = requests.filter(
            item => item.request_status === 'Pending'
        ).length;

        completedElement.textContent = requests.filter(
            item => item.request_status === 'Returned'
        ).length;
    }

    function renderTracking(request) {
        const tracking = [
            {
                label: 'Reviewed by',
                value: request.reviewed_by_name
            },
            {
                label: 'Decision date',
                value: formatDateTime(request.approved_at)
            },
            {
                label: 'Released by',
                value: request.released_by_name
            },
            {
                label: 'Release date',
                value: formatDateTime(request.released_at)
            },
            {
                label: 'Received by',
                value: request.received_by_name
            },
            {
                label: 'Return date',
                value: formatDateTime(request.returned_at)
            }
        ].filter(item => item.value);

        if (!tracking.length) return '';

        return `
            <div class="request-tracking">
                <h4>Request Tracking</h4>
                <div class="request-tracking-grid">
                    ${tracking.map(item => `
                        <div class="request-tracking-item">
                            <small>${escapeHTML(item.label)}</small>
                            <strong>${escapeHTML(item.value)}</strong>
                        </div>
                    `).join('')}
                </div>
            </div>
        `;
    }

    function renderItem(item) {
        const requested = Number(item.quantity_requested) || 0;
        const released = Number(item.quantity_released) || 0;
        const returned = Number(item.quantity_returned) || 0;
        const outstanding = Math.max(released - returned, 0);
        const awaitingRelease = Math.max(requested - released, 0);

        return `
            <div class="request-item">
                <div class="request-item-name">
                    <strong>${escapeHTML(item.equipment_name)}</strong>
                </div>

                <div class="request-item-quantities">
                    <span>Requested: ${requested}</span>
                    <span>Released: ${released}</span>
                    <span>Returned: ${returned}</span>
                    <span>Awaiting Release: ${awaitingRelease}</span>
                    <span>Currently Borrowed: ${outstanding}</span>
                </div>
            </div>
        `;
    }

    function renderRequests() {
        const term = search.value.trim().toLowerCase();

        const filtered = requests.filter(request => {
            const itemNames = (request.items || [])
                .map(item => item.equipment_name)
                .join(' ');

            const searchable = [
                request.request_id,
                request.purpose,
                request.request_status,
                request.requested_date,
                request.due_date,
                request.remarks,
                request.staff_remarks,
                request.reviewed_by_name,
                request.released_by_name,
                request.received_by_name,
                itemNames
            ].join(' ').toLowerCase();

            return searchable.includes(term);
        });

        countElement.textContent =
            `${filtered.length} of ${requests.length} request(s)`;

        updateSummary();

        if (!filtered.length) {
            list.innerHTML = `
                <div class="request-empty">
                    <i class="fa-solid fa-inbox"></i>
                    <h3>No borrowing requests found</h3>
                    <p class="muted">
                        Your submitted equipment requests will appear here.
                    </p>
                </div>
            `;
            return;
        }

        list.innerHTML = filtered.map(request => {
            const items = Array.isArray(request.items)
                ? request.items
                : [];

            return `
                <article class="student-request">

                    <div class="request-header">
                        <div>
                            <h3>Request #${escapeHTML(request.request_id)}</h3>
                            <p class="muted">
                                Submitted ${escapeHTML(formatDate(request.created_at))}
                            </p>
                        </div>

                        <span class="request-status ${getStatusClass(request.request_status)}">
                            ${escapeHTML(request.request_status || 'Unknown')}
                        </span>
                    </div>

                    <div class="request-details">
                        <div class="request-detail">
                            <small>Borrow Date</small>
                            <strong>${escapeHTML(formatDate(request.requested_date))}</strong>
                        </div>

                        <div class="request-detail">
                            <small>Due Date</small>
                            <strong>${escapeHTML(formatDate(request.due_date))}</strong>
                        </div>

                        <div class="request-detail">
                            <small>Purpose</small>
                            <strong>${escapeHTML(request.purpose || 'Not specified')}</strong>
                        </div>

                        <div class="request-detail">
                            <small>Equipment Items</small>
                            <strong>${items.length}</strong>
                        </div>
                    </div>

                    ${renderTracking(request)}

                    <div class="request-items">
                        <h4>Equipment Quantity Details</h4>

                        ${
                            items.length
                                ? items.map(renderItem).join('')
                                : '<p class="muted">No equipment details available.</p>'
                        }
                    </div>

                    ${
                        request.remarks
                            ? `
                                <div class="request-remarks">
                                    <strong>Request / Review Remarks:</strong>
                                    ${escapeHTML(request.remarks)}
                                </div>
                            `
                            : ''
                    }

                    ${
                        request.staff_remarks
                            ? `
                                <div class="request-remarks">
                                    <strong>Staff Return Remarks:</strong>
                                    ${escapeHTML(request.staff_remarks)}
                                </div>
                            `
                            : ''
                    }

                </article>
            `;
        }).join('');
    }

    async function loadRequests() {
        list.innerHTML = `
            <div class="request-empty">
                <i class="fa-solid fa-spinner fa-spin"></i>
                <p>Loading your borrowing requests...</p>
            </div>
        `;

        try {
            const result = await apiRequest(`${API}/borrowing`);

            requests = Array.isArray(result.requests)
                ? result.requests
                : [];

            renderRequests();

        } catch (error) {
            list.innerHTML = `
                <div class="request-empty">
                    <i class="fa-solid fa-circle-exclamation"></i>
                    <h3>Unable to load requests</h3>
                    <p>${escapeHTML(error.message)}</p>
                </div>
            `;

            countElement.textContent = 'Unable to load requests';
        }
    }

    search.addEventListener('input', renderRequests);

    loadRequests();
});