document.addEventListener('DOMContentLoaded', () => {
    const API_URL = `${window.EQUIPTRACK_API_BASE}/maintenance`;
    const token = () => sessionStorage.getItem('equiptrack_token');

    const tableBody = document.getElementById('maintenanceTableBody');
    const searchInput = document.getElementById('tableSearch');
    const recordCount = document.getElementById('recordCount');
    const addButton = document.getElementById('primaryAction');

    let records = [];
    let equipmentOptions = [];
    let staffOptions = [];

    const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, char => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
    })[char]);

    const formatDate = value => {
        if (!value) return '—';
        if (typeof value === 'string') return value.slice(0, 10);
        return new Date(value).toISOString().slice(0, 10);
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
        if (document.getElementById('maintenanceModalStyles')) return;

        const style = document.createElement('style');
        style.id = 'maintenanceModalStyles';
        style.textContent = `
            .maintenance-modal-overlay {
                position: fixed; inset: 0; background: rgba(0,0,0,.65);
                display: flex; align-items: center; justify-content: center;
                padding: 20px; z-index: 9999; overflow-y: auto;
            }
            .maintenance-modal {
                background: var(--card-bg, #1e293b); color: var(--text-color, #fff);
                width: 100%; max-width: 570px; padding: 25px;
                border-radius: 14px; max-height: 90vh; overflow-y: auto;
                border: 1px solid rgba(255,255,255,.1);
            }
            .maintenance-modal h2 { margin: 0 0 18px; }
            .maintenance-form-grid {
                display: grid; grid-template-columns: 1fr 1fr; gap: 14px;
            }
            .maintenance-field { display: flex; flex-direction: column; gap: 7px; }
            .maintenance-field.full { grid-column: 1 / -1; }
            .maintenance-field label { font-size: 13px; font-weight: 600; }
            .maintenance-field input, .maintenance-field select,
            .maintenance-field textarea {
                width: 100%; padding: 11px; border-radius: 7px;
                border: 1px solid #475569; background: #0f172a;
                color: white; box-sizing: border-box;
            }
            .maintenance-field textarea { min-height: 85px; resize: vertical; }
            .maintenance-field input:disabled { opacity: .65; }
            .maintenance-modal-actions {
                display: flex; justify-content: flex-end; gap: 10px;
                margin-top: 20px; flex-wrap: wrap;
            }
            .maintenance-action {
                border: 0; border-radius: 6px; padding: 7px 10px;
                margin: 2px; cursor: pointer; font-weight: 600;
            }
            .maintenance-edit { background: #2563eb; color: white; }
            .maintenance-complete { background: #15803d; color: white; }
            .maintenance-delete { background: #b91c1c; color: white; }
            .maintenance-status {
                display: inline-block; padding: 5px 9px; border-radius: 20px;
                font-size: 12px; font-weight: 600;
            }
            .maintenance-pending { background: #78350f; color: #fef3c7; }
            .maintenance-progress { background: #1e40af; color: #dbeafe; }
            .maintenance-completed { background: #14532d; color: #dcfce7; }
            .maintenance-issue { max-width: 260px; white-space: normal; line-height: 1.5; }
            @media(max-width: 600px) {
                .maintenance-form-grid { grid-template-columns: 1fr; }
                .maintenance-field.full { grid-column: auto; }
            }
        `;
        document.head.appendChild(style);
    }

    function statusHTML(status) {
        const classes = {
            'Pending': 'maintenance-pending',
            'In Progress': 'maintenance-progress',
            'Completed': 'maintenance-completed'
        };

        return `<span class="maintenance-status ${classes[status] || ''}">
            ${escapeHTML(status)}
        </span>`;
    }

    function renderRecords() {
        const term = (searchInput?.value || '').toLowerCase();

        const filtered = records.filter(record => {
            const text = [
                record.maintenance_id,
                record.equipment_name,
                record.maintenance_description,
                record.maintenance_date,
                record.assigned_staff,
                record.maintenance_status,
                record.remarks
            ].join(' ').toLowerCase();

            return text.includes(term);
        });

        recordCount.textContent = `${filtered.length} record(s) shown`;

        if (!filtered.length) {
            tableBody.innerHTML = `
                <tr><td colspan="7" style="text-align:center;padding:25px;">
                    No maintenance records found.
                </td></tr>`;
            return;
        }

        tableBody.innerHTML = filtered.map(record => {
            const id = Number(record.maintenance_id);
            const completed = record.maintenance_status === 'Completed';

            return `
                <tr>
                    <td>MT-${String(id).padStart(3, '0')}</td>
                    <td>${escapeHTML(record.equipment_name)}
                        <small style="display:block;opacity:.7;">
                            Quantity: ${Number(record.quantity_affected)}
                        </small>
                    </td>
                    <td class="maintenance-issue">
                        ${escapeHTML(record.maintenance_description)}
                    </td>
                    <td>${formatDate(record.maintenance_date)}</td>
                    <td>${escapeHTML(record.assigned_staff || 'Unassigned')}</td>
                    <td>${statusHTML(record.maintenance_status)}</td>
                    <td>
                        <button class="maintenance-action maintenance-edit"
                            data-action="edit" data-id="${id}" title="Edit">
                            <i class="fa-solid fa-pen"></i>
                        </button>
                        ${!completed ? `
                            <button class="maintenance-action maintenance-complete"
                                data-action="complete" data-id="${id}" title="Complete">
                                <i class="fa-solid fa-check"></i>
                            </button>
                        ` : `
                            <button class="maintenance-action maintenance-delete"
                                data-action="delete" data-id="${id}" title="Delete">
                                <i class="fa-solid fa-trash"></i>
                            </button>
                        `}
                    </td>
                </tr>`;
        }).join('');
    }

    async function loadMaintenance() {
        tableBody.innerHTML = `
            <tr><td colspan="7" style="text-align:center;padding:20px;">
                Loading maintenance records...
            </td></tr>`;

        try {
            const [recordData, optionData] = await Promise.all([
                apiRequest(API_URL),
                apiRequest(`${API_URL}/options`)
            ]);

            records = recordData.records || [];
            equipmentOptions = optionData.equipment || [];
            staffOptions = optionData.staff || [];

            renderRecords();
        } catch (error) {
            console.error('Maintenance loading error:', error);
            tableBody.innerHTML = `
                <tr><td colspan="7" style="text-align:center;padding:20px;">
                    ${escapeHTML(error.message)}
                </td></tr>`;
            recordCount.textContent = 'Unable to load records';
        }
    }

    function closeModal() {
        document.querySelector('.maintenance-modal-overlay')?.remove();
    }

    function openModal(record = null) {
        injectStyles();
        closeModal();

        const editing = Boolean(record);

        const equipmentHTML = equipmentOptions.map(item => `
            <option value="${item.equipment_id}"
                ${record && Number(record.equipment_id) === Number(item.equipment_id) ? 'selected' : ''}
                ${!editing && Number(item.available_quantity) <= 0 ? 'disabled' : ''}>
                ${escapeHTML(item.equipment_name)}
                (${item.available_quantity} available)
            </option>
        `).join('');

        const staffHTML = staffOptions.map(item => `
            <option value="${item.staff_id}"
                ${record && Number(record.staff_id) === Number(item.staff_id) ? 'selected' : ''}>
                ${escapeHTML(item.first_name)} ${escapeHTML(item.last_name)}
                (${escapeHTML(item.employee_number)})
            </option>
        `).join('');

        const overlay = document.createElement('div');
        overlay.className = 'maintenance-modal-overlay';

        overlay.innerHTML = `
            <div class="maintenance-modal">
                <h2>${editing ? 'Edit Maintenance Record' : 'Add Maintenance Record'}</h2>

                <form id="maintenanceForm">
                    <div class="maintenance-form-grid">

                        <div class="maintenance-field full">
                            <label>Equipment</label>
                            <select id="maintenanceEquipment" required
                                ${editing ? 'disabled' : ''}>
                                <option value="">Select equipment</option>
                                ${equipmentHTML}
                            </select>
                        </div>

                        <div class="maintenance-field">
                            <label>Quantity Affected</label>
                            <input type="number" id="maintenanceQuantity"
                                min="1" value="${editing ? Number(record.quantity_affected) : 1}"
                                required ${editing ? 'disabled' : ''}>
                        </div>

                        <div class="maintenance-field">
                            <label>Maintenance Date</label>
                            <input type="date" id="maintenanceDate"
                                value="${editing ? formatDate(record.maintenance_date) : new Date().toISOString().slice(0,10)}"
                                required>
                        </div>

                        <div class="maintenance-field full">
                            <label>Assigned Staff</label>
                            <select id="maintenanceStaff">
                                <option value="">Unassigned</option>
                                ${staffHTML}
                            </select>
                        </div>

                        <div class="maintenance-field full">
                            <label>Issue / Maintenance Description</label>
                            <textarea id="maintenanceDescription" required>${editing ? escapeHTML(record.maintenance_description) : ''}</textarea>
                        </div>

                        <div class="maintenance-field full">
                            <label>Remarks</label>
                            <textarea id="maintenanceRemarks">${editing ? escapeHTML(record.remarks || '') : ''}</textarea>
                        </div>
                    </div>

                    <div class="maintenance-modal-actions">
                        <button type="button" class="btn btn-secondary" id="cancelMaintenance">
                            Cancel
                        </button>
                        <button type="submit" class="btn btn-primary">
                            ${editing ? 'Save Changes' : 'Add Record'}
                        </button>
                    </div>
                </form>
            </div>`;

        overlay.addEventListener('click', event => {
            if (event.target === overlay) closeModal();
        });

        document.body.appendChild(overlay);

        document.getElementById('cancelMaintenance').addEventListener('click', closeModal);

        const equipmentSelect = document.getElementById('maintenanceEquipment');
        const quantityInput = document.getElementById('maintenanceQuantity');

        equipmentSelect.addEventListener('change', () => {
            const selected = equipmentOptions.find(item =>
                Number(item.equipment_id) === Number(equipmentSelect.value)
            );

            if (selected) {
                quantityInput.max = selected.available_quantity;
                quantityInput.value = Math.min(
                    Number(quantityInput.value) || 1,
                    Number(selected.available_quantity)
                );
            }
        });

        document.getElementById('maintenanceForm').addEventListener('submit', event => {
            event.preventDefault();
            saveMaintenance(record);
        });
    }

    async function saveMaintenance(record) {
        const editing = Boolean(record);

        const payload = {
            staffId: document.getElementById('maintenanceStaff').value || null,
            description: document.getElementById('maintenanceDescription').value.trim(),
            maintenanceDate: document.getElementById('maintenanceDate').value,
            remarks: document.getElementById('maintenanceRemarks').value.trim()
        };

        if (!editing) {
            payload.equipmentId = document.getElementById('maintenanceEquipment').value;
            payload.quantityAffected = document.getElementById('maintenanceQuantity').value;
        }

        try {
            const button = document.querySelector('#maintenanceForm button[type="submit"]');
            button.disabled = true;
            button.textContent = 'Saving...';

            const url = editing ? `${API_URL}/${record.maintenance_id}` : API_URL;

            await apiRequest(url, {
                method: editing ? 'PUT' : 'POST',
                body: JSON.stringify(payload)
            });

            closeModal();
            alert(editing ? 'Maintenance record updated successfully.' : 'Maintenance record added successfully.');
            await loadMaintenance();

        } catch (error) {
            alert(error.message);
            const button = document.querySelector('#maintenanceForm button[type="submit"]');
            if (button) {
                button.disabled = false;
                button.textContent = editing ? 'Save Changes' : 'Add Record';
            }
        }
    }

    async function completeMaintenance(id) {
        const record = records.find(item => Number(item.maintenance_id) === id);
        if (!record) return;

        if (!confirm(
            `Complete maintenance for ${record.equipment_name}?\n\n` +
            `${record.quantity_affected} unit(s) will be restored to available inventory.`
        )) return;

        try {
            await apiRequest(`${API_URL}/${id}/complete`, { method: 'PATCH' });
            alert('Maintenance completed. Equipment quantity restored.');
            await loadMaintenance();
        } catch (error) {
            alert(error.message);
        }
    }

    async function deleteMaintenance(id) {
        if (!confirm('Delete this completed maintenance history?')) return;

        try {
            await apiRequest(`${API_URL}/${id}`, { method: 'DELETE' });
            alert('Maintenance history deleted successfully.');
            await loadMaintenance();
        } catch (error) {
            alert(error.message);
        }
    }

    addButton?.addEventListener('click', () => openModal());

    searchInput?.addEventListener('input', renderRecords);

    tableBody.addEventListener('click', event => {
        const button = event.target.closest('button[data-action]');
        if (!button) return;

        const id = Number(button.dataset.id);
        const action = button.dataset.action;
        const record = records.find(item => Number(item.maintenance_id) === id);

        if (!record) return;

        if (action === 'edit') openModal(record);
        if (action === 'complete') completeMaintenance(id);
        if (action === 'delete') deleteMaintenance(id);
    });

    loadMaintenance();
});
