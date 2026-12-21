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
            method: 'GET',
            headers: {
                Authorization: `Bearer ${token}`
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

    function getStatusClass(status) {
        const normalized = String(status || '')
            .toLowerCase()
            .replace(/\s+/g, '-');

        return `status-${normalized}`;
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

                    <div class="request-items">
                        <h4>Requested Equipment</h4>

                        ${
                            items.length
                                ? items.map(item => `
                                    <div class="request-item">
                                        <span>${escapeHTML(item.equipment_name)}</span>
                                        <span>
                                            Requested: ${escapeHTML(item.quantity_requested)}
                                            · Released: ${escapeHTML(item.quantity_released)}
                                            · Returned: ${escapeHTML(item.quantity_returned)}
                                        </span>
                                    </div>
                                `).join('')
                                : '<p class="muted">No equipment details available.</p>'
                        }
                    </div>

                    ${
                        request.remarks
                            ? `
                                <div class="request-remarks">
                                    <strong>Remarks:</strong>
                                    ${escapeHTML(request.remarks)}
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
