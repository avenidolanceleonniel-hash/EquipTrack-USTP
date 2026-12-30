document.addEventListener('DOMContentLoaded', () => {
    const API_URL = `${window.EQUIPTRACK_API_BASE}/payments`;
    const token = () => sessionStorage.getItem('equiptrack_token');
    const currentUser = typeof EquipTrackAuth !== 'undefined' ? EquipTrackAuth.getUser() : null;
    const userRole = currentUser?.role || '';
    const isAdmin = userRole === 'Admin';

    const tableBody = document.getElementById('paymentsTableBody');
    const searchInput = document.getElementById('tableSearch');
    const recordCount = document.getElementById('recordCount');
    const addButton = document.getElementById('primaryAction');

    let records = [];
    let requestOptions = [];

    const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, char => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
    })[char]);

    const formatDate = value => {
        if (!value) return '\u2014';
        return String(value).replace('T', ' ').slice(0, 16);
    };

    const formatInputDate = value => {
        if (!value) return '';
        return String(value).replace('T', ' ').slice(0, 16);
    };

    const formatAmount = value => Number(value || 0).toLocaleString(
        'en-PH',
        { minimumFractionDigits: 2, maximumFractionDigits: 2 }
    );

    const peso = value => `\u20B1${formatAmount(value)}`;

    const localDateTime = () => {
        const now = new Date();
        const offset = now.getTimezoneOffset() * 60000;
        return new Date(now.getTime() - offset).toISOString().slice(0, 16);
    };

    async function apiRequest(url, options = {}) {
        const response = await fetch(url, {
            ...options,
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token()}`,
                ...(options.headers || {})
            }
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok || data.success === false) {
            throw new Error(data.message || `Request failed (${response.status})`);
        }

        return data;
    }

    function injectStyles() {
        if (document.getElementById('paymentModalStyles')) return;

        const style = document.createElement('style');
        style.id = 'paymentModalStyles';
        style.textContent = `
            .payment-modal-overlay {
                position: fixed;
                inset: 0;
                background: rgba(0,0,0,.65);
                display: flex;
                align-items: center;
                justify-content: center;
                padding: 20px;
                z-index: 9999;
                overflow-y: auto;
            }

            .payment-modal {
                background: var(--card-bg, #1e293b);
                color: var(--text-color, #fff);
                width: 100%;
                max-width: 620px;
                padding: 25px;
                border-radius: 14px;
                max-height: 90vh;
                overflow-y: auto;
                border: 1px solid rgba(255,255,255,.1);
            }

            .payment-modal h2 { margin: 0 0 18px; }

            .payment-form-grid {
                display: grid;
                grid-template-columns: 1fr 1fr;
                gap: 14px;
            }

            .payment-field {
                display: flex;
                flex-direction: column;
                gap: 7px;
            }

            .payment-field.full { grid-column: 1 / -1; }

            .payment-field label {
                font-size: 13px;
                font-weight: 600;
            }

            .payment-field input,
            .payment-field select,
            .payment-field textarea {
                width: 100%;
                padding: 11px;
                border-radius: 7px;
                border: 1px solid #475569;
                background: #0f172a;
                color: white;
                box-sizing: border-box;
            }

            .payment-field textarea {
                min-height: 75px;
                resize: vertical;
            }

            .payment-modal-actions {
                display: flex;
                justify-content: flex-end;
                gap: 10px;
                margin-top: 20px;
                flex-wrap: wrap;
            }

            .payment-summary {
                background: rgba(15,23,42,.75);
                border: 1px solid #475569;
                padding: 13px;
                border-radius: 9px;
                grid-column: 1 / -1;
            }

            .payment-summary-row {
                display: flex;
                justify-content: space-between;
                gap: 12px;
                margin: 5px 0;
                font-size: 13px;
            }

            .payment-summary-row strong {
                text-align: right;
            }

            .payment-summary .balance {
                color: #86efac;
                font-weight: 700;
                border-top: 1px solid #475569;
                padding-top: 9px;
                margin-top: 9px;
            }

            .payment-type,
            .payment-status {
                display: inline-block;
                padding: 5px 9px;
                border-radius: 20px;
                font-size: 11px;
                font-weight: 700;
                white-space: nowrap;
            }

            .type-invoice { background: #1e3a8a; color: #dbeafe; }
            .type-installment { background: #14532d; color: #dcfce7; }
            .type-legacy { background: #475569; color: #f1f5f9; }

            .payment-status-paid { background: #14532d; color: #dcfce7; }
            .payment-status-received { background: #0f766e; color: #ccfbf1; }
            .payment-status-pending { background: #78350f; color: #fef3c7; }
            .payment-status-unpaid { background: #7f1d1d; color: #fee2e2; }
            .payment-status-partial { background: #1e40af; color: #dbeafe; }
            .payment-status-refunded { background: #581c87; color: #f3e8ff; }

            .payment-action {
                border: 0;
                border-radius: 6px;
                padding: 7px 10px;
                margin: 2px;
                cursor: pointer;
                font-weight: 600;
                color: white;
            }

            .payment-edit { background: #2563eb; }
            .payment-delete { background: #b91c1c; }

            .payment-protected {
                font-size: 12px;
                opacity: .65;
            }

            .payment-amount {
                font-weight: 700;
                white-space: nowrap;
            }

            @media(max-width: 600px) {
                .payment-form-grid { grid-template-columns: 1fr; }
                .payment-field.full { grid-column: auto; }
            }
        `;
        document.head.appendChild(style);
    }

    function typeHTML(type) {
        const classes = {
            Invoice: 'type-invoice',
            Installment: 'type-installment',
            Legacy: 'type-legacy'
        };

        return `<span class="payment-type ${classes[type] || 'type-legacy'}">
            ${escapeHTML(type || 'Legacy')}
        </span>`;
    }

    function statusHTML(status) {
        const classes = {
            Paid: 'payment-status-paid',
            Received: 'payment-status-received',
            Pending: 'payment-status-pending',
            Unpaid: 'payment-status-unpaid',
            'Partially Paid': 'payment-status-partial',
            Refunded: 'payment-status-refunded'
        };

        return `<span class="payment-status ${classes[status] || ''}">
            ${escapeHTML(status || 'Unknown')}
        </span>`;
    }

    function renderRecords() {
        const term = (searchInput?.value || '').toLowerCase();

        const filtered = records.filter(record => [
            record.payment_id,
            record.request_id,
            record.payment_type,
            record.student_name,
            record.student_number,
            record.reference_number,
            record.amount,
            record.invoice_amount,
            record.total_paid,
            record.remaining_balance,
            record.payment_method,
            record.payment_status,
            record.payment_date,
            record.recorded_by_name,
            record.remarks
        ].join(' ').toLowerCase().includes(term));

        recordCount.textContent = `${filtered.length} record(s) shown`;

        if (!filtered.length) {
            tableBody.innerHTML = `
                <tr><td colspan="11" style="text-align:center;padding:25px;">
                    No payment records found.
                </td></tr>`;
            return;
        }

        tableBody.innerHTML = filtered.map(record => {
            const id = Number(record.payment_id);
            const type = record.payment_type || 'Legacy';
            const canManage = isAdmin;

            const paid = Number(record.total_paid || 0);
            const balance = record.remaining_balance === null ||
                record.remaining_balance === undefined
                ? null
                : Number(record.remaining_balance);

            let actions = '<span class="payment-protected">View only</span>';

            if (canManage) {
                actions = `
                    <button class="payment-action payment-edit"
                        data-action="edit" data-id="${id}" title="Edit ${escapeHTML(type)}">
                        <i class="fa-solid fa-pen"></i>
                    </button>
                    <button class="payment-action payment-delete"
                        data-action="delete" data-id="${id}" title="Delete ${escapeHTML(type)}">
                        <i class="fa-solid fa-trash"></i>
                    </button>`;
            }

            return `
                <tr>
                    <td>PAY-${String(id).padStart(3, '0')}</td>
                    <td>
                        ${escapeHTML(record.student_name)}
                        <small style="display:block;opacity:.7;">
                            ${escapeHTML(record.student_number || '')}
                        </small>
                    </td>
                    <td>REQ-${String(record.request_id).padStart(3, '0')}</td>
                    <td>${typeHTML(type)}</td>
                    <td class="payment-amount">${peso(record.amount)}</td>
                    <td>${peso(paid)}</td>
                    <td class="payment-amount">
                        ${balance === null ? '\u2014' : peso(balance)}
                    </td>
                    <td>${escapeHTML(record.payment_method || '\u2014')}</td>
                    <td>${formatDate(record.payment_date)}</td>
                    <td>${statusHTML(record.payment_status)}</td>
                    <td>${actions}</td>
                </tr>`;
        }).join('');
    }

    async function loadPayments() {
        tableBody.innerHTML = `
            <tr><td colspan="11" style="text-align:center;padding:20px;">
                Loading payment records...
            </td></tr>`;

        try {
            const [recordData, optionData] = await Promise.all([
                apiRequest(API_URL),
                apiRequest(`${API_URL}/options`)
            ]);

            records = recordData.records || [];
            requestOptions = optionData.requests || [];

            renderRecords();
        } catch (error) {
            console.error('Payments loading error:', error);
            tableBody.innerHTML = `
                <tr><td colspan="11" style="text-align:center;padding:20px;">
                    ${escapeHTML(error.message)}
                </td></tr>`;
            recordCount.textContent = 'Unable to load records';
        }
    }

    function closeModal() {
        document.querySelector('.payment-modal-overlay')?.remove();
    }

    function getRequestOption(requestId) {
        return requestOptions.find(
            item => Number(item.request_id) === Number(requestId)
        );
    }

    function updateRequestSummary() {
        const select = document.getElementById('paymentRequest');
        const summary = document.getElementById('paymentRequestSummary');
        if (!select || !summary) return;

        const item = getRequestOption(select.value);

        if (!item) {
            summary.innerHTML = 'Select a finalized invoice to view its balance.';
            return;
        }

        summary.innerHTML = `
            <div class="payment-summary-row">
                <span>Invoice Amount</span>
                <strong>${peso(item.invoice_amount)}</strong>
            </div>
            <div class="payment-summary-row">
                <span>Already Paid</span>
                <strong>${peso(item.total_paid)}</strong>
            </div>
            <div class="payment-summary-row balance">
                <span>Remaining Balance</span>
                <strong>${peso(item.remaining_balance)}</strong>
            </div>`;
    }

    function openModal(record = null) {
        if (record && !isAdmin) return;
        injectStyles();
        closeModal();

        const editing = Boolean(record);

        const requestHTML = editing
            ? `<option value="${Number(record.request_id)}" selected>
                REQ-${String(record.request_id).padStart(3, '0')} \u2014
                ${escapeHTML(record.student_name)}
               </option>`
            : requestOptions.map(item => `
                <option value="${item.request_id}">
                    REQ-${String(item.request_id).padStart(3, '0')} \u2014
                    ${escapeHTML(item.student_name)}
                    (${escapeHTML(item.student_number)})
                </option>
            `).join('');

        const methods = ['Cash', 'GCash', 'Bank Transfer', 'Other'];

        const methodHTML = methods.map(method => `
            <option value="${method}"
                ${record?.payment_method === method ? 'selected' : ''}>
                ${method}
            </option>
        `).join('');

        const installmentStatuses = ['Pending', 'Received'];

        const installmentStatusHTML = installmentStatuses.map(status => `
            <option value="${status}"
                ${record?.payment_status === status ? 'selected' : ''}>
                ${status}
            </option>
        `).join('');

        const overlay = document.createElement('div');
        overlay.className = 'payment-modal-overlay';

        overlay.innerHTML = `
            <div class="payment-modal">
                <h2>${editing ? 'Edit Installment' : 'Record Installment Payment'}</h2>

                <p class="muted" style="margin-bottom:18px;">
                    Only finalized rental invoices with an outstanding balance
                    are available for payment.
                </p>

                <form id="paymentForm">
                    <div class="payment-form-grid">

                        <div class="payment-field full">
                            <label>Borrowing Request / Student</label>
                            <select id="paymentRequest" required
                                ${editing ? 'disabled' : ''}>
                                <option value="">Select borrowing request</option>
                                ${requestHTML}
                            </select>
                        </div>

                        ${!editing ? `
                            <div class="payment-summary" id="paymentRequestSummary">
                                Select a finalized invoice to view its balance.
                            </div>
                        ` : `
                            <div class="payment-summary">
                                <div class="payment-summary-row">
                                    <span>Invoice Amount</span>
                                    <strong>${peso(record.invoice_amount)}</strong>
                                </div>
                                <div class="payment-summary-row">
                                    <span>Total Paid</span>
                                    <strong>${peso(record.total_paid)}</strong>
                                </div>
                                <div class="payment-summary-row balance">
                                    <span>Current Balance</span>
                                    <strong>${record.remaining_balance == null ? '\u2014' : peso(record.remaining_balance)}</strong>
                                </div>
                            </div>
                        `}

                        <div class="payment-field">
                            <label>Installment Amount (\u20B1)</label>
                            <input type="number" id="paymentAmount"
                                min="0.01" step="0.01"
                                max="${editing && record.remaining_balance != null
                                    ? (Number(record.remaining_balance) +
                                        (record.payment_status === 'Paid' ? Number(record.amount) : 0)).toFixed(2)
                                    : ''}"
                                value="${editing ? Number(record.amount).toFixed(2) : ''}"
                                required>
                        </div>

                        <div class="payment-field">
                            <label>Payment Method</label>
                            <select id="paymentMethod" required>
                                ${methodHTML}
                            </select>
                        </div>


                        ${editing ? `
                            <div class="payment-field">
                                <label>Payment Status</label>
                                <select id="paymentStatus" required>
                                    ${installmentStatusHTML}
                                </select>
                            </div>
                        ` : ''}

                        <div class="payment-field">
                            <label>Payment Date</label>
                            <input type="datetime-local" id="paymentDate"
                                value="${editing
                                    ? formatInputDate(record.payment_date)
                                    : localDateTime()}">
                        </div>

                        <div class="payment-field full">
                            <label>Reference Number</label>
                            <input type="text" id="paymentReference"
                                maxlength="100"
                                value="${editing ? escapeHTML(record.reference_number || '') : ''}"
                                placeholder="Optional transaction reference">
                        </div>

                        <div class="payment-field full">
                            <label>Remarks</label>
                            <textarea id="paymentRemarks"
                                placeholder="Optional notes">${editing
                                    ? escapeHTML(record.remarks || '')
                                    : ''}</textarea>
                        </div>
                    </div>

                    <div class="payment-modal-actions">
                        <button type="button" class="btn btn-secondary" id="cancelPayment">
                            Cancel
                        </button>
                        <button type="submit" class="btn btn-primary">
                            ${editing ? 'Save Changes' : 'Record Payment'}
                        </button>
                    </div>
                </form>
            </div>`;

        overlay.addEventListener('click', event => {
            if (event.target === overlay) closeModal();
        });

        document.body.appendChild(overlay);

        document.getElementById('cancelPayment')
            .addEventListener('click', closeModal);

        document.getElementById('paymentRequest')
            .addEventListener('change', updateRequestSummary);

        document.getElementById('paymentForm')
            .addEventListener('submit', event => {
                event.preventDefault();
                savePayment(record);
            });

        if (!editing) updateRequestSummary();
    }

    function openAdminRecordModal(record) {
        if (!isAdmin || !record) return;

        const type = record.payment_type || 'Legacy';
        if (type !== 'Invoice' && type !== 'Legacy') return;

        injectStyles();
        closeModal();

        const isInvoice = type === 'Invoice';
        const methods = ['Cash', 'GCash', 'Bank Transfer', 'Other'];
        const statuses = [
            'Pending',
            'Paid',
            'Partially Paid',
            'Unpaid',
            'Refunded'
        ];

        const methodHTML = methods.map(method => `
            <option value="${method}"
                ${record.payment_method === method ? 'selected' : ''}>
                ${method}
            </option>
        `).join('');

        const statusHTML = statuses.map(status => `
            <option value="${status}"
                ${record.payment_status === status ? 'selected' : ''}>
                ${status}
            </option>
        `).join('');

        const dateValue = record.payment_date
            ? String(record.payment_date).replace(' ', 'T').slice(0, 16)
            : '';

        const overlay = document.createElement('div');
        overlay.className = 'payment-modal-overlay';

        overlay.innerHTML = `
            <div class="payment-modal">
                <h2>Edit ${type} Record</h2>

                <p class="muted" style="margin-bottom:18px;">
                    ${isInvoice
                        ? 'Adjust the official rental invoice amount. Payment status is recalculated automatically from paid installments.'
                        : 'Update this historical payment record. Legacy records remain separate from the current invoice and installment workflow.'}
                </p>

                <form id="adminPaymentForm">
                    <div class="payment-form-grid">

                        <div class="payment-field full">
                            <label>Borrowing Request / Student</label>
                            <input type="text" disabled
                                value="REQ-${String(record.request_id).padStart(3, '0')} � ${escapeHTML(record.student_name)}">
                        </div>

                        ${isInvoice ? `
                            <div class="payment-summary">
                                <div class="payment-summary-row">
                                    <span>Currently Paid</span>
                                    <strong>${peso(record.total_paid)}</strong>
                                </div>
                                <div class="payment-summary-row balance">
                                    <span>Current Balance</span>
                                    <strong>${record.remaining_balance == null
                                        ? '\u2014'
                                        : peso(record.remaining_balance)}</strong>
                                </div>
                            </div>
                        ` : ''}

                        <div class="payment-field full">
                            <label>${isInvoice ? 'Invoice Amount' : 'Legacy Payment Amount'} (\u20B1)</label>
                            <input type="number" id="adminPaymentAmount"
                                min="0.01" step="0.01"
                                value="${Number(record.amount).toFixed(2)}"
                                required>
                        </div>

                        ${!isInvoice ? `
                            <div class="payment-field">
                                <label>Payment Method</label>
                                <select id="adminPaymentMethod" required>
                                    ${methodHTML}
                                </select>
                            </div>

                            <div class="payment-field">
                                <label>Payment Status</label>
                                <select id="adminPaymentStatus" required>
                                    ${statusHTML}
                                </select>
                            </div>

                            <div class="payment-field full">
                                <label>Payment Date</label>
                                <input type="datetime-local" id="adminPaymentDate"
                                    value="${dateValue}">
                            </div>

                            <div class="payment-field full">
                                <label>Reference Number</label>
                                <input type="text" id="adminPaymentReference"
                                    maxlength="100"
                                    value="${escapeHTML(record.reference_number || '')}">
                            </div>
                        ` : ''}

                        <div class="payment-field full">
                            <label>Remarks</label>
                            <textarea id="adminPaymentRemarks"
                                placeholder="Optional notes">${escapeHTML(record.remarks || '')}</textarea>
                        </div>
                    </div>

                    <div class="payment-modal-actions">
                        <button type="button" class="btn btn-secondary"
                            id="cancelAdminPayment">Cancel</button>
                        <button type="submit" class="btn btn-primary">
                            Save Changes
                        </button>
                    </div>
                </form>
            </div>`;

        overlay.addEventListener('click', event => {
            if (event.target === overlay) closeModal();
        });

        document.body.appendChild(overlay);

        document.getElementById('cancelAdminPayment')
            .addEventListener('click', closeModal);

        document.getElementById('adminPaymentForm')
            .addEventListener('submit', async event => {
                event.preventDefault();

                const amount = Number(
                    document.getElementById('adminPaymentAmount').value
                );

                if (!Number.isFinite(amount) || amount <= 0) {
                    alert('Enter a valid amount greater than zero.');
                    return;
                }

                const payload = {
                    requestId: Number(record.request_id),
                    amount: amount.toFixed(2),
                    remarks: document.getElementById('adminPaymentRemarks').value.trim()
                };

                if (!isInvoice) {
                    payload.paymentMethod =
                        document.getElementById('adminPaymentMethod').value;
                    payload.paymentStatus =
                        document.getElementById('adminPaymentStatus').value;
                    payload.paymentDate =
                        document.getElementById('adminPaymentDate').value
                            ? document.getElementById('adminPaymentDate').value.replace('T', ' ') + ':00'
                            : null;
                    payload.referenceNumber =
                        document.getElementById('adminPaymentReference').value.trim();
                }

                const submitButton = document.querySelector(
                    '#adminPaymentForm button[type="submit"]'
                );

                try {
                    submitButton.disabled = true;
                    submitButton.textContent = 'Saving...';

                    await apiRequest(`${API_URL}/${record.payment_id}`, {
                        method: 'PUT',
                        body: JSON.stringify(payload)
                    });

                    closeModal();
                    alert(`${type} record updated successfully.`);
                    await loadPayments();

                } catch (error) {
                    alert(error.message);

                    if (submitButton) {
                        submitButton.disabled = false;
                        submitButton.textContent = 'Save Changes';
                    }
                }
            });
    }
    async function savePayment(record) {
        const editing = Boolean(record);

        const amount = Number(document.getElementById('paymentAmount').value);

        if (!Number.isFinite(amount) || amount <= 0) {
            alert('Enter a valid installment amount greater than zero.');
            return;
        }

        const payload = {
            requestId: document.getElementById('paymentRequest').value,
            amount: amount.toFixed(2),
            paymentMethod: document.getElementById('paymentMethod').value,
            paymentDate: document.getElementById('paymentDate').value
                ? document.getElementById('paymentDate').value.replace('T', ' ') + ':00'
                : null,
            referenceNumber: document.getElementById('paymentReference').value.trim(),
            remarks: document.getElementById('paymentRemarks').value.trim()
        };

        if (editing) {
            payload.paymentStatus =
                document.getElementById('paymentStatus').value;
        }

        try {
            const button = document.querySelector('#paymentForm button[type="submit"]');
            button.disabled = true;
            button.textContent = 'Saving...';

            await apiRequest(
                editing ? `${API_URL}/${record.payment_id}` : API_URL,
                {
                    method: editing ? 'PUT' : 'POST',
                    body: JSON.stringify(payload)
                }
            );

            closeModal();
            alert(editing
                ? 'Installment updated successfully.'
                : 'Installment recorded successfully.');

            await loadPayments();
        } catch (error) {
            alert(error.message);

            const button = document.querySelector('#paymentForm button[type="submit"]');
            if (button) {
                button.disabled = false;
                button.textContent = editing ? 'Save Changes' : 'Record Payment';
            }
        }
    }

    async function deletePayment(id) {
        const record = records.find(item => Number(item.payment_id) === id);
        if (!record) return;

        const type = record.payment_type || 'Legacy';

        if (!isAdmin) return;

        const warning = type === 'Invoice'
            ? '\n\nDeletion will be rejected if installment records are attached.'
            : type === 'Installment'
                ? '\n\nThe invoice balance will be recalculated.'
                : '\n\nThis removes a historical payment record.';

        if (!confirm(
            `Delete ${type} PAY-${String(id).padStart(3, '0')} for ${record.student_name}?${warning}`
        )) return;

        try {
            await apiRequest(`${API_URL}/${id}`, { method: 'DELETE' });
            alert(`${type} record deleted successfully.`);
            await loadPayments();
        } catch (error) {
            alert(error.message);
        }
    }

    addButton?.addEventListener('click', () => {
        if (!requestOptions.length) {
            alert('There are currently no finalized invoices with an outstanding balance.');
            return;
        }

        openModal();
    });

    searchInput?.addEventListener('input', renderRecords);

    tableBody.addEventListener('click', event => {
        const button = event.target.closest('button[data-action]');
        if (!button) return;

        const id = Number(button.dataset.id);
        const action = button.dataset.action;
        const record = records.find(item => Number(item.payment_id) === id);

        if (!record) return;

        const type = record.payment_type || 'Legacy';

        if (!isAdmin) return;

        if (action === 'edit') {
            if (type === 'Installment') {
                openModal(record);
            } else {
                openAdminRecordModal(record);
            }
        }

        if (action === 'delete') {
            deletePayment(id);
        }
    });

    injectStyles();
    loadPayments();
});
