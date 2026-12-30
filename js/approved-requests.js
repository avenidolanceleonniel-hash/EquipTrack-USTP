document.addEventListener('DOMContentLoaded', () => {
    const API_URL = `${window.EQUIPTRACK_API_BASE}/borrowing`;

    const tableBody = document.querySelector('#dataTable tbody');
    const searchInput = document.getElementById('tableSearch');
    const recordCount = document.getElementById('recordCount');

    let approvedRequests = [];

    const escapeHTML = value => String(value ?? '').replace(
        /[&<>"']/g,
        char => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#039;'
        })[char]
    );

    const token = () => sessionStorage.getItem('equiptrack_token');

    const formatDate = value => {
        if (!value) return '—';

        const raw = String(value);
        const datePart = raw.substring(0, 10);
        const match = datePart.match(/^(\d{4})-(\d{2})-(\d{2})$/);

        if (!match) return escapeHTML(raw);

        const date = new Date(
            Number(match[1]),
            Number(match[2]) - 1,
            Number(match[3])
        );

        return date.toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric'
        });
    };

    const formatDateTime = value => {
        if (!value) return '—';

        const raw = String(value);
        const normalized = raw.replace(' ', 'T');
        const date = new Date(normalized);

        if (Number.isNaN(date.getTime())) {
            return escapeHTML(raw);
        }

        return date.toLocaleString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
            hour: 'numeric',
            minute: '2-digit'
        });
    };

    const getItems = request => {
        return (request.items || []).map(item => {
            const quantity = Number(item.quantity_requested) || 0;

            return `
                <div class="approved-item">
                    <span>${escapeHTML(item.equipment_name || 'Unnamed equipment')}</span>
                    <strong>× ${quantity}</strong>
                </div>
            `;
        }).join('');
    };

    const injectStyles = () => {
        if (document.getElementById('approvedRequestsStyles')) return;

        const style = document.createElement('style');
        style.id = 'approvedRequestsStyles';

        style.textContent = `
            .approved-status {
                display: inline-block;
                padding: 5px 11px;
                border-radius: 20px;
                background: rgba(34, 197, 94, 0.13);
                color: #22c55e;
                font-size: 12px;
                font-weight: 600;
            }

            .approved-details-btn {
                white-space: nowrap;
            }

            .approved-modal-overlay {
                position: fixed;
                inset: 0;
                z-index: 9999;
                display: flex;
                align-items: center;
                justify-content: center;
                padding: 20px;
                background: rgba(0, 0, 0, 0.65);
            }

            .approved-modal {
                width: 100%;
                max-width: 620px;
                max-height: 85vh;
                overflow-y: auto;
                padding: 24px;
                border-radius: 12px;
                background: var(--panel-bg, #20251d);
                color: var(--text-primary, #fff);
                border: 1px solid rgba(255,255,255,0.1);
            }

            .approved-modal-header {
                display: flex;
                justify-content: space-between;
                align-items: center;
                gap: 12px;
                margin-bottom: 20px;
            }

            .approved-modal-close {
                border: 0;
                background: transparent;
                color: inherit;
                font-size: 24px;
                cursor: pointer;
            }

            .approved-detail-grid {
                display: grid;
                grid-template-columns: repeat(2, minmax(0, 1fr));
                gap: 16px;
                margin-bottom: 20px;
            }

            .approved-detail-label {
                display: block;
                margin-bottom: 5px;
                color: var(--text-muted, #999);
                font-size: 12px;
            }

            .approved-detail-value {
                overflow-wrap: anywhere;
                font-size: 14px;
            }

            .approved-detail-section {
                margin-top: 18px;
            }

            .approved-detail-section h4 {
                margin-bottom: 10px;
            }

            .approved-item {
                display: flex;
                justify-content: space-between;
                gap: 12px;
                padding: 10px 0;
                border-bottom: 1px solid rgba(255,255,255,0.1);
                font-size: 14px;
            }

            .approved-modal-actions {
                display: flex;
                justify-content: flex-end;
                margin-top: 22px;
            }

            @media (max-width: 520px) {
                .approved-detail-grid {
                    grid-template-columns: 1fr;
                }

                .approved-modal {
                    padding: 18px;
                }
            }
        `;

        document.head.appendChild(style);
    };

    const renderTable = () => {
        const search = (searchInput.value || '').trim().toLowerCase();

        const filtered = approvedRequests.filter(request => {
            const itemNames = (request.items || [])
                .map(item => item.equipment_name || '')
                .join(' ');

            const searchableText = [
                request.request_id,
                request.student_name,
                request.student_number,
                itemNames,
                request.approved_by_name,
                request.approved_at
            ].join(' ').toLowerCase();

            return searchableText.includes(search);
        });

        recordCount.textContent =
            `${filtered.length} of ${approvedRequests.length} approved requests`;

        if (filtered.length === 0) {
            tableBody.innerHTML = `
                <tr>
                    <td colspan="7" class="empty-state">
                        No approved borrowing requests found.
                    </td>
                </tr>
            `;
            return;
        }

        tableBody.innerHTML = filtered.map(request => {
            const itemNames = (request.items || []).map(item => `
                ${escapeHTML(item.equipment_name || 'Unnamed equipment')}
                (× ${Number(item.quantity_requested) || 0})
            `).join('<br>');

            return `
                <tr>
                    <td>REQ-${String(request.request_id).padStart(3, '0')}</td>
                    <td>
                        <strong>${escapeHTML(request.student_name)}</strong>
                        <small class="muted">${escapeHTML(request.student_number)}</small>
                    </td>
                    <td>${itemNames || '—'}</td>
                    <td>${escapeHTML(request.approved_by_name || 'Not recorded')}</td>
                    <td>${formatDateTime(request.approved_at)}</td>
                    <td><span class="approved-status">Approved</span></td>
                    <td>
                        <button
                            type="button"
                            class="btn btn-sm btn-primary approved-details-btn"
                            data-action="view"
                            data-id="${Number(request.request_id)}">
                            <i class="fa-solid fa-eye"></i> View Details
                        </button>
                    </td>
                </tr>
            `;
        }).join('');
    };

    const closeModal = () => {
        document.querySelector('.approved-modal-overlay')?.remove();
    };

    const showDetails = request => {
        closeModal();

        const items = getItems(request);

        const overlay = document.createElement('div');
        overlay.className = 'approved-modal-overlay';

        overlay.innerHTML = `
            <section class="approved-modal" role="dialog"
                aria-modal="true" aria-labelledby="approvedModalTitle">

                <div class="approved-modal-header">
                    <div>
                        <h3 id="approvedModalTitle">Request Details</h3>
                        <span class="muted">
                            REQ-${String(request.request_id).padStart(3, '0')}
                        </span>
                    </div>
                    <button type="button" class="approved-modal-close"
                        aria-label="Close details">&times;</button>
                </div>

                <div class="approved-detail-grid">
                    <div>
                        <span class="approved-detail-label">Student</span>
                        <div class="approved-detail-value">
                            ${escapeHTML(request.student_name)}
                        </div>
                    </div>

                    <div>
                        <span class="approved-detail-label">Student Number</span>
                        <div class="approved-detail-value">
                            ${escapeHTML(request.student_number)}
                        </div>
                    </div>

                    <div>
                        <span class="approved-detail-label">Borrow Date</span>
                        <div class="approved-detail-value">
                            ${formatDate(request.requested_date)}
                        </div>
                    </div>

                    <div>
                        <span class="approved-detail-label">Due Date</span>
                        <div class="approved-detail-value">
                            ${formatDate(request.due_date)}
                        </div>
                    </div>

                    <div>
                        <span class="approved-detail-label">Approved By</span>
                        <div class="approved-detail-value">
                            ${escapeHTML(request.approved_by_name || 'Not recorded')}
                        </div>
                    </div>

                    <div>
                        <span class="approved-detail-label">Approved At</span>
                        <div class="approved-detail-value">
                            ${formatDateTime(request.approved_at)}
                        </div>
                    </div>
                </div>

                <div class="approved-detail-section">
                    <h4>Equipment Requested</h4>
                    ${items || '<p class="muted">No equipment details available.</p>'}
                </div>

                <div class="approved-detail-section">
                    <h4>Purpose</h4>
                    <p>${escapeHTML(request.purpose || '—')}</p>
                </div>

                <div class="approved-detail-section">
                    <h4>Remarks</h4>
                    <p>${escapeHTML(request.remarks || '—')}</p>
                </div>

                <div class="approved-modal-actions">
                    <button type="button" class="btn btn-primary"
                        data-close-modal>Close</button>
                </div>
            </section>
        `;

        document.body.appendChild(overlay);

        overlay.querySelector('.approved-modal-close')
            .addEventListener('click', closeModal);

        overlay.querySelector('[data-close-modal]')
            .addEventListener('click', closeModal);

        overlay.addEventListener('click', event => {
            if (event.target === overlay) closeModal();
        });
    };

    const loadApprovedRequests = async () => {
        tableBody.innerHTML = `
            <tr><td colspan="7" class="empty-state">Loading approved requests...</td></tr>
        `;

        try {
            const response = await fetch(API_URL, {
                headers: {
                    Authorization: `Bearer ${token()}`
                }
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.message || 'Unable to load approved requests.');
            }

            approvedRequests = (data.requests || []).filter(request =>
                String(request.request_status).toLowerCase() === 'approved'
            );

            renderTable();

        } catch (error) {
            console.error('Approved Requests:', error);

            recordCount.textContent = 'Unable to load records';

            tableBody.innerHTML = `
                <tr>
                    <td colspan="7" class="empty-state">
                        ${escapeHTML(error.message)}
                    </td>
                </tr>
            `;
        }
    };

    tableBody.addEventListener('click', event => {
        const button = event.target.closest('[data-action="view"]');

        if (!button) return;

        const requestId = Number(button.dataset.id);

        const request = approvedRequests.find(item =>
            Number(item.request_id) === requestId
        );

        if (request) showDetails(request);
    });

    searchInput.addEventListener('input', renderTable);

    document.addEventListener('keydown', event => {
        if (event.key === 'Escape') closeModal();
    });

    injectStyles();
    loadApprovedRequests();
});