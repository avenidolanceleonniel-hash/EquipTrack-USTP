document.addEventListener('DOMContentLoaded', () => {
    const API_URL = `${window.EQUIPTRACK_API_BASE}/release-return`;

    const tableBody = document.getElementById('releaseReturnTableBody');
    const searchInput = document.getElementById('tableSearch');
    const recordCount = document.getElementById('recordCount');
    const refreshButton = document.getElementById('refreshRecords');

    let records = [];

    const getToken = () => sessionStorage.getItem('equiptrack_token');

    async function apiRequest(url, options = {}) {
        const response = await fetch(url, {
            ...options,
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${getToken()}`,
                ...(options.headers || {})
            }
        });

        const data = await response.json();

        if (!response.ok || !data.success) {
            throw new Error(data.message || 'Something went wrong.');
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

    function formatDate(value) {
        if (!value) return '—';

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) return '—';

        return date.toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric'
        });
    }

    function formatDateTime(value) {
        if (!value) return '—';

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) return '—';

        return date.toLocaleString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
            hour: 'numeric',
            minute: '2-digit'
        });
    }

    function statusClass(status) {
        return String(status).toLowerCase().replace(/\s+/g, '-');
    }

    function renderRecords() {
        const search = searchInput.value.toLowerCase().trim();

        const filtered = records.filter(record => {
            const equipmentNames = record.items
                .map(item => item.equipment_name)
                .join(' ');

            return [
                `REQ-${String(record.request_id).padStart(3, '0')}`,
                record.student_name,
                record.student_number,
                equipmentNames,
                record.request_status
            ].join(' ').toLowerCase().includes(search);
        });

        recordCount.textContent = `${filtered.length} record(s)`;

        if (filtered.length === 0) {
            tableBody.innerHTML = `
                <tr>
                    <td colspan="8">No release or return records found.</td>
                </tr>
            `;
            return;
        }

        tableBody.innerHTML = filtered.map(record => {
            const requestId =
                `REQ-${String(record.request_id).padStart(3, '0')}`;

            const equipment = record.items.map(item => {
                return `
                    <div>
                        ${escapeHTML(item.equipment_name)}
                        <span class="muted">
                            (Released: ${item.quantity_released}/${item.quantity_requested},
                            Returned: ${item.quantity_returned})
                        </span>
                    </div>
                `;
            }).join('');

            const canRelease = record.items.some(item =>
                Number(item.quantity_released) <
                Number(item.quantity_requested)
            );

            const canReturn = record.items.some(item =>
                Number(item.quantity_returned) <
                Number(item.quantity_released)
            );

            let actions = '';

            if (canRelease) {
                actions += `
                    <button class="btn btn-primary"
                        data-action="release"
                        data-id="${record.request_id}">
                        <i class="fa-solid fa-box"></i> Release
                    </button>
                `;
            }

            if (canReturn) {
                actions += `
                    <button class="btn btn-secondary"
                        data-action="return"
                        data-id="${record.request_id}">
                        <i class="fa-solid fa-rotate-left"></i> Return
                    </button>
                `;
            }

            if (!actions) {
                actions = '<span class="muted">Completed</span>';
            }

            return `
                <tr>
                    <td><strong>${requestId}</strong></td>

                    <td>
                        <strong>${escapeHTML(record.student_name)}</strong>
                        <small class="muted" style="display:block">
                            ${escapeHTML(record.student_number)}
                        </small>
                    </td>

                    <td>${equipment}</td>

                    <td>${formatDateTime(record.released_at)}</td>

                    <td>${formatDate(record.due_date)}</td>

                    <td>${formatDateTime(record.returned_at)}</td>

                    <td>
                        <span class="status-badge ${statusClass(record.request_status)}">
                            ${escapeHTML(record.request_status)}
                        </span>
                    </td>

                    <td>${actions}</td>
                </tr>
            `;
        }).join('');
    }

    async function loadRecords() {
        tableBody.innerHTML = `
            <tr><td colspan="8">Loading records...</td></tr>
        `;

        try {
            const data = await apiRequest(API_URL);
            records = data.records || [];
            renderRecords();

        } catch (error) {
            console.error(error);

            tableBody.innerHTML = `
                <tr>
                    <td colspan="8">${escapeHTML(error.message)}</td>
                </tr>
            `;

            recordCount.textContent = 'Unable to load records';
        }
    }

    function openModal(title, content, submitText, onSubmit) {
        document.getElementById('releaseReturnModal')?.remove();

        const modal = document.createElement('div');
        modal.id = 'releaseReturnModal';

        modal.style.cssText = `
            position:fixed;
            inset:0;
            background:rgba(0,0,0,.65);
            z-index:9999;
            display:flex;
            align-items:center;
            justify-content:center;
            padding:20px;
            overflow-y:auto;
        `;

        modal.innerHTML = `
            <div style="
                background:var(--card, #172033);
                color:var(--text, #fff);
                width:100%;
                max-width:650px;
                max-height:90vh;
                overflow-y:auto;
                padding:25px;
                border-radius:12px;
                border:1px solid var(--border, #333);
            ">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:15px">
                    <h2 style="margin:0">${escapeHTML(title)}</h2>
                    <button type="button" id="closeReleaseModal"
                        class="btn btn-secondary">✕</button>
                </div>

                <form id="releaseReturnForm" style="margin-top:20px">
                    ${content}

                    <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:20px">
                        <button type="button" class="btn btn-secondary" id="cancelReleaseModal">
                            Cancel
                        </button>

                        <button type="submit" class="btn btn-primary">
                            ${escapeHTML(submitText)}
                        </button>
                    </div>
                </form>
            </div>
        `;

        document.body.appendChild(modal);

        const close = () => modal.remove();

        modal.querySelector('#closeReleaseModal').addEventListener('click', close);
        modal.querySelector('#cancelReleaseModal').addEventListener('click', close);

        modal.querySelector('#releaseReturnForm').addEventListener('submit', async event => {
            event.preventDefault();

            const submitButton = event.submitter;
            submitButton.disabled = true;
            submitButton.textContent = 'Processing...';

            try {
                await onSubmit(new FormData(event.target));
                close();
                await loadRecords();

            } catch (error) {
                alert(error.message);
                submitButton.disabled = false;
                submitButton.textContent = submitText;
            }
        });
    }

    function openReleaseModal(request) {
        const requestId =
            `REQ-${String(request.request_id).padStart(3, '0')}`;

        const content = `
            <p class="muted">
                Record the actual quantity handed over to the borrower.
                You may release fewer items than requested.
            </p>

            ${request.items
                .filter(item =>
                    Number(item.quantity_released) <
                    Number(item.quantity_requested)
                )
                .map(item => {
                    const remaining =
                        Number(item.quantity_requested) -
                        Number(item.quantity_released);

                    return `
                        <div style="padding:12px;border:1px solid var(--border,#444);border-radius:8px;margin-bottom:12px">
                            <strong>${escapeHTML(item.equipment_name)}</strong>

                            <p class="muted">
                                Remaining to release: ${remaining}
                            </p>

                            <label>Quantity to release</label>
                            <input
                                type="number"
                                name="quantity_${item.detail_id}"
                                min="1"
                                max="${remaining}"
                                value="${remaining}"
                                required
                                style="width:100%;margin:6px 0 12px;padding:10px"
                            >

                            <label>Condition before release</label>
                            <select
                                name="condition_${item.detail_id}"
                                style="width:100%;padding:10px"
                            >
                                <option value="Good">Good</option>
                                <option value="Needs Inspection">Needs Inspection</option>
                            </select>
                        </div>
                    `;
                }).join('')}

            <p class="muted">
                Request: <strong>${requestId}</strong>
            </p>
        `;

        openModal(
            'Release Equipment',
            content,
            'Confirm Release',
            async formData => {
                const items = [];

                for (const item of request.items) {
                    const field = `quantity_${item.detail_id}`;
                    const value = formData.get(field);

                    if (value !== null) {
                        items.push({
                            detail_id: item.detail_id,
                            quantity: Number(value),
                            condition_before: formData.get(
                                `condition_${item.detail_id}`
                            )
                        });
                    }
                }

                await apiRequest(`${API_URL}/${request.request_id}/release`, {
                    method: 'POST',
                    body: JSON.stringify({ items })
                });

                alert('Equipment released successfully!');
            }
        );
    }

    function openReturnModal(request) {
        const requestId =
            `REQ-${String(request.request_id).padStart(3, '0')}`;

        const content = `
            <p class="muted">
                Enter the quantity returned. Specify how many of those
                returned items are damaged.
            </p>

            ${request.items
                .filter(item =>
                    Number(item.quantity_returned) <
                    Number(item.quantity_released)
                )
                .map(item => {
                    const remaining =
                        Number(item.quantity_released) -
                        Number(item.quantity_returned);

                    return `
                        <div style="padding:12px;border:1px solid var(--border,#444);border-radius:8px;margin-bottom:12px">
                            <strong>${escapeHTML(item.equipment_name)}</strong>

                            <p class="muted">
                                Outstanding quantity: ${remaining}
                            </p>

                            <label>Quantity returned</label>
                            <input
                                type="number"
                                name="quantity_${item.detail_id}"
                                min="1"
                                max="${remaining}"
                                value="${remaining}"
                                required
                                style="width:100%;margin:6px 0 12px;padding:10px"
                            >

                            <label>Damaged quantity</label>
                            <input
                                type="number"
                                name="damaged_${item.detail_id}"
                                min="0"
                                max="${remaining}"
                                value="0"
                                required
                                style="width:100%;margin:6px 0 12px;padding:10px"
                            >

                            <small class="muted">
                                Undamaged returned items will be restored to available inventory.
                            </small>
                        </div>
                    `;
                }).join('')}

            <label>Remarks</label>
            <textarea
                name="remarks"
                rows="3"
                placeholder="Optional return remarks..."
                style="width:100%;padding:10px;margin-top:6px"
            ></textarea>

            <p class="muted" style="margin-top:12px">
                Request: <strong>${requestId}</strong>
            </p>
        `;

        openModal(
            'Return Equipment',
            content,
            'Confirm Return',
            async formData => {
                const items = [];

                for (const item of request.items) {
                    const field = `quantity_${item.detail_id}`;
                    const value = formData.get(field);

                    if (value !== null) {
                        const quantity = Number(value);
                        const damaged = Number(
                            formData.get(`damaged_${item.detail_id}`)
                        );

                        if (damaged > quantity) {
                            throw new Error(
                                `Damaged quantity cannot exceed returned quantity for ${item.equipment_name}.`
                            );
                        }

                        items.push({
                            detail_id: item.detail_id,
                            quantity,
                            damaged_quantity: damaged
                        });
                    }
                }

                await apiRequest(`${API_URL}/${request.request_id}/return`, {
                    method: 'POST',
                    body: JSON.stringify({
                        items,
                        remarks: formData.get('remarks')
                    })
                });

                alert('Equipment return recorded successfully!');
            }
        );
    }

    tableBody.addEventListener('click', event => {
        const button = event.target.closest('[data-action]');

        if (!button) return;

        const requestId = Number(button.dataset.id);
        const request = records.find(
            record => Number(record.request_id) === requestId
        );

        if (!request) return;

        if (button.dataset.action === 'release') {
            openReleaseModal(request);
        }

        if (button.dataset.action === 'return') {
            openReturnModal(request);
        }
    });

    searchInput.addEventListener('input', renderRecords);
    refreshButton.addEventListener('click', loadRecords);

    loadRecords();
});