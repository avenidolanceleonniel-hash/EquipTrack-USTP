
document.addEventListener('DOMContentLoaded', () => {
    const API_URL = `${window.EQUIPTRACK_API_BASE}/borrowing`;

    const tableBody = document.querySelector('#dataTable tbody');
    const searchInput = document.getElementById('tableSearch');
    const recordCount = document.getElementById('recordCount');
    const primaryAction = document.getElementById('primaryAction');
    const currentUser = EquipTrackAuth.getUser();

    if (primaryAction && currentUser?.role !== 'Admin') {
        primaryAction.remove();
    }

    let requests = [];
    let students = [];
    let equipment = [];

    const token = () => sessionStorage.getItem('equiptrack_token');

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

    const apiRequest = async (url, options = {}) => {
        const response = await fetch(url, {
            ...options,
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token()}`,
                ...(options.headers || {})
            }
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.message || 'Request failed.');
        }

        return data;
    };

    const formatDate = value => {
        if (!value) return '—';

        const date = new Date(value);
        if (Number.isNaN(date.getTime())) return value;

        return date.toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
            timeZone: 'UTC'
        });
    };

    const formatDateTime = value => {
        if (!value) return '—';

        const date = new Date(value);
        if (Number.isNaN(date.getTime())) return value;

        return date.toLocaleString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
            hour: 'numeric',
            minute: '2-digit'
        });
    };

    const studentName = student =>
        `${student.first_name} ${student.middle_name ? student.middle_name + ' ' : ''}${student.last_name}`;

    const statusClass = status => {
        return String(status).toLowerCase().replace(/\s+/g, '-');
    };

    const loadData = async () => {
        try {
            const [requestData, optionData] = await Promise.all([
                apiRequest(API_URL),
                apiRequest(`${API_URL}/options`)
            ]);

            requests = requestData.requests || [];
            students = optionData.students || [];
            equipment = optionData.equipment || [];

            renderTable();

        } catch (error) {
            console.error(error);

            tableBody.innerHTML = `
                <tr>
                    <td colspan="8" class="empty-state">
                        ${escapeHTML(error.message)}
                    </td>
                </tr>
            `;
        }
    };

    const renderTable = () => {
        const search = (searchInput.value || '').toLowerCase();

        const filtered = requests.filter(request => {
            const itemNames = (request.items || [])
                .map(item => item.equipment_name)
                .join(' ');

            const text = [
                request.request_id,
                request.student_name,
                request.student_number,
                itemNames,
                request.request_status
            ].join(' ').toLowerCase();

            return text.includes(search);
        });

        recordCount.textContent =
            `${filtered.length} of ${requests.length} requests`;

        if (filtered.length === 0) {
            tableBody.innerHTML = `
                <tr>
                    <td colspan="8" class="empty-state">
                        No borrowing requests found.
                    </td>
                </tr>
            `;
            return;
        }

        tableBody.innerHTML = filtered.map(request => {
            const itemNames = (request.items || []).map(item => {
                return `${escapeHTML(item.equipment_name)} (x${item.quantity_requested})`;
            }).join('<br>');

            const actions = request.request_status === 'Pending'
                ? `
                    <button class="btn btn-sm btn-primary"
                        data-action="approve"
                        data-id="${request.request_id}">
                        <i class="fa-solid fa-check"></i> Approve
                    </button>
                    <button class="btn btn-sm btn-danger"
                        data-action="reject"
                        data-id="${request.request_id}">
                        <i class="fa-solid fa-xmark"></i> Reject
                    </button>
                `
                : `<span class="muted">No actions</span>`;

            return `
                <tr>
                    <td>REQ-${String(request.request_id).padStart(3, '0')}</td>
                    <td>
                        <strong>${escapeHTML(request.student_name)}</strong>
                        <small class="muted">${escapeHTML(request.student_number)}</small>
                    </td>
                    <td>${itemNames || '—'}</td>
                    <td>${formatDateTime(request.created_at)}</td>
                    <td>${formatDate(request.requested_date)}</td>
                    <td>${formatDate(request.due_date)}</td>
                    <td>
                        <span class="status-badge status-${statusClass(request.request_status)}">
                            ${escapeHTML(request.request_status)}
                        </span>
                    </td>
                    <td class="action-cell">${actions}</td>
                </tr>
            `;
        }).join('');
    };

    const modalStyles = document.createElement('style');

    modalStyles.textContent = `
        .borrow-modal-overlay {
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

        .borrow-modal {
            width: 100%;
            max-width: 680px;
            max-height: 90vh;
            overflow-y: auto;
            background: var(--card, #171b24);
            color: var(--text, #fff);
            border: 1px solid var(--border, #303746);
            border-radius: 14px;
            padding: 24px;
        }

        .borrow-modal h2 {
            margin: 0 0 6px;
        }

        .borrow-modal .form-group {
            margin-bottom: 15px;
        }

        .borrow-modal label {
            display: block;
            margin-bottom: 7px;
            font-weight: 600;
        }

        .borrow-modal input,
        .borrow-modal select,
        .borrow-modal textarea {
            width: 100%;
            padding: 11px 12px;
            border-radius: 7px;
            border: 1px solid var(--border, #303746);
            background: var(--input-bg, #202633);
            color: inherit;
            font: inherit;
        }

        .borrow-modal textarea {
            resize: vertical;
            min-height: 75px;
        }

        .borrow-modal .borrow-grid {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 14px;
        }

        .borrow-item-row {
            display: grid;
            grid-template-columns: 1fr 100px 40px;
            gap: 9px;
            margin-bottom: 10px;
            align-items: end;
        }

        .borrow-modal .modal-actions {
            display: flex;
            justify-content: flex-end;
            gap: 10px;
            margin-top: 22px;
        }

        .borrow-modal .btn-danger {
            background: #dc3545;
            color: white;
        }

        .borrow-modal .btn-secondary {
            background: #495365;
            color: white;
        }

        .borrow-modal .btn-sm {
            padding: 7px 10px;
            font-size: 12px;
        }

        .borrow-modal .muted {
            color: var(--muted, #9ca3af);
        }

        .borrow-modal .section-title {
            margin: 20px 0 12px;
            font-size: 15px;
        }

        .status-badge {
            display: inline-block;
            padding: 5px 9px;
            border-radius: 20px;
            font-size: 12px;
            font-weight: 600;
            background: #374151;
            color: #fff;
        }

        .status-pending { background: #854d0e; color: #fef3c7; }
        .status-approved { background: #166534; color: #dcfce7; }
        .status-rejected { background: #991b1b; color: #fee2e2; }
        .status-released { background: #1e40af; color: #dbeafe; }
        .status-partially-returned { background: #92400e; color: #fef3c7; }
        .status-returned { background: #065f46; color: #d1fae5; }
        .status-cancelled { background: #4b5563; color: #f3f4f6; }

        .action-cell {
            min-width: 150px;
            white-space: nowrap;
        }

        .action-cell button {
            margin: 2px;
        }

        .empty-state {
            text-align: center;
            padding: 30px !important;
            color: var(--muted, #9ca3af);
        }

        @media(max-width:600px) {
            .borrow-modal .borrow-grid {
                grid-template-columns: 1fr;
                gap: 0;
            }

            .borrow-item-row {
                grid-template-columns: 1fr 75px 35px;
            }
        }
    `;

    document.head.appendChild(modalStyles);

    const closeModal = () => {
        document.querySelector('.borrow-modal-overlay')?.remove();
    };

    const openRequestModal = () => {
        if (students.length === 0) {
            alert('Please add a student before creating a borrowing request.');
            return;
        }

        if (equipment.length === 0) {
            alert('There is no available equipment to borrow.');
            return;
        }

        const today = new Date();
        const todayString = [
            today.getFullYear(),
            String(today.getMonth() + 1).padStart(2, '0'),
            String(today.getDate()).padStart(2, '0')
        ].join('-');

        const overlay = document.createElement('div');
        overlay.className = 'borrow-modal-overlay';

        overlay.innerHTML = `
            <div class="borrow-modal">
                <h2>New Borrowing Request</h2>
                <p class="muted">Enter the student and equipment details.</p>

                <form id="borrowingForm">
                    <div class="form-group">
                        <label for="borrowStudent">Student *</label>
                        <select id="borrowStudent" required>
                            <option value="">Select student</option>
                            ${students.map(student => `
                                <option value="${student.student_id}">
                                    ${escapeHTML(student.student_number)} -
                                    ${escapeHTML(studentName(student))}
                                </option>
                            `).join('')}
                        </select>
                    </div>

                    <div class="borrow-grid">
                        <div class="form-group">
                            <label for="borrowDate">Borrow Date *</label>
                            <input type="date" id="borrowDate"
                                value="${todayString}" required>
                        </div>

                        <div class="form-group">
                            <label for="dueDate">Due Date *</label>
                            <input type="date" id="dueDate"
                                value="${todayString}" required>
                        </div>
                    </div>

                    <div class="form-group">
                        <label for="borrowPurpose">Purpose</label>
                        <textarea id="borrowPurpose"
                            placeholder="Enter the purpose of borrowing"></textarea>
                    </div>

                    <h3 class="section-title">Equipment Items</h3>

                    <div id="borrowItems"></div>

                    <button type="button" class="btn btn-secondary"
                        id="addBorrowItem">
                        <i class="fa-solid fa-plus"></i> Add Equipment
                    </button>

                    <div class="form-group" style="margin-top:18px">
                        <label for="borrowRemarks">Remarks</label>
                        <textarea id="borrowRemarks"
                            placeholder="Optional remarks"></textarea>
                    </div>

                    <div class="modal-actions">
                        <button type="button" class="btn btn-secondary"
                            id="cancelBorrow">Cancel</button>
                        <button type="submit" class="btn btn-primary">
                            Submit Request
                        </button>
                    </div>
                </form>
            </div>
        `;

        document.body.appendChild(overlay);

        const itemContainer = overlay.querySelector('#borrowItems');

        const addItemRow = () => {
            const row = document.createElement('div');
            row.className = 'borrow-item-row';

            row.innerHTML = `
                <div class="form-group">
                    <label>Equipment</label>
                    <select class="borrow-equipment" required>
                        <option value="">Select equipment</option>
                        ${equipment.map(item => `
                            <option value="${item.equipment_id}">
                                ${escapeHTML(item.equipment_name)}
                                (${item.available_quantity} available)
                            </option>
                        `).join('')}
                    </select>
                </div>

                <div class="form-group">
                    <label>Quantity</label>
                    <input type="number" class="borrow-quantity"
                        min="1" step="1" value="1" required>
                </div>

                <button type="button" class="btn btn-danger btn-sm remove-item"
                    title="Remove item">
                    <i class="fa-solid fa-trash"></i>
                </button>
            `;

            row.querySelector('.remove-item').addEventListener('click', () => {
                if (itemContainer.children.length === 1) {
                    alert('At least one equipment item is required.');
                    return;
                }

                row.remove();
            });

            itemContainer.appendChild(row);
        };

        addItemRow();

        overlay.querySelector('#addBorrowItem')
            .addEventListener('click', addItemRow);

        overlay.querySelector('#cancelBorrow')
            .addEventListener('click', closeModal);

        overlay.querySelector('#borrowingForm')
            .addEventListener('submit', async event => {
                event.preventDefault();

                const items = [...itemContainer.querySelectorAll('.borrow-item-row')]
                    .map(row => ({
                        equipment_id: Number(
                            row.querySelector('.borrow-equipment').value
                        ),
                        quantity_requested: Number(
                            row.querySelector('.borrow-quantity').value
                        )
                    }));

                if (items.some(item =>
                    !item.equipment_id ||
                    !Number.isInteger(item.quantity_requested) ||
                    item.quantity_requested <= 0
                )) {
                    alert('Please complete all equipment selections and quantities.');
                    return;
                }

                const selectedIds = items.map(item => item.equipment_id);

                if (new Set(selectedIds).size !== selectedIds.length) {
                    alert('Please select each equipment item only once.');
                    return;
                }

                const submitButton = overlay.querySelector(
                    'button[type="submit"]'
                );

                submitButton.disabled = true;
                submitButton.textContent = 'Submitting...';

                try {
                    await apiRequest(API_URL, {
                        method: 'POST',
                        body: JSON.stringify({
                            student_id: Number(
                                overlay.querySelector('#borrowStudent').value
                            ),
                            requested_date: overlay.querySelector('#borrowDate').value,
                            due_date: overlay.querySelector('#dueDate').value,
                            purpose: overlay.querySelector('#borrowPurpose').value,
                            remarks: overlay.querySelector('#borrowRemarks').value,
                            items
                        })
                    });

                    closeModal();
                    await loadData();
                    alert('Borrowing request created successfully.');

                } catch (error) {
                    alert(error.message);
                    submitButton.disabled = false;
                    submitButton.textContent = 'Submit Request';
                }
            });
    };

    const changeStatus = async (requestId, status) => {
        const action = status === 'Approved' ? 'approve' : 'reject';

        if (!confirm(`Are you sure you want to ${action} this request?`)) {
            return;
        }

        try {
            await apiRequest(`${API_URL}/${requestId}/status`, {
                method: 'PUT',
                body: JSON.stringify({
                    request_status: status
                })
            });

            await loadData();
            alert(`Request ${status.toLowerCase()} successfully.`);

        } catch (error) {
            alert(error.message);
        }
    };

    tableBody.addEventListener('click', event => {
        const button = event.target.closest('button[data-action]');

        if (!button) return;

        const requestId = Number(button.dataset.id);

        if (button.dataset.action === 'approve') {
            changeStatus(requestId, 'Approved');
        }

        if (button.dataset.action === 'reject') {
            changeStatus(requestId, 'Rejected');
        }
    });

    searchInput.addEventListener('input', renderTable);

    primaryAction.addEventListener('click', openRequestModal);

    loadData();
});
