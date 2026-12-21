
document.addEventListener('DOMContentLoaded', () => {
    const API_URL = `${window.EQUIPTRACK_API_BASE}/staff`;

    const tableBody = document.querySelector('#dataTable tbody');
    const searchInput = document.getElementById('tableSearch');
    const recordCount = document.getElementById('recordCount');
    const addButton = document.getElementById('primaryAction');
    const menuToggle = document.getElementById('menuToggle');
    const sidebar = document.getElementById('sidebar');

    let staffRecords = [];

    function getToken() {
        return sessionStorage.getItem('equiptrack_token');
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

        if (response.status === 401 || response.status === 403) {
            sessionStorage.removeItem('equiptrack_token');
            sessionStorage.removeItem('equiptrack_user');
            window.location.replace('../login.html');
            throw new Error('Your session has expired. Please log in again.');
        }

        if (!response.ok) {
            throw new Error(data.message || 'Request failed.');
        }

        return data;
    }

    async function loadStaff() {
        try {
            const data = await apiRequest(API_URL);
            staffRecords = data.staff || [];
            renderStaff();
        } catch (error) {
            tableBody.innerHTML = `
                <tr>
                    <td colspan="6">${escapeHTML(error.message)}</td>
                </tr>
            `;
            recordCount.textContent = 'Unable to load records';
        }
    }

    function renderStaff() {
        const searchTerm = searchInput.value.trim().toLowerCase();

        const filtered = staffRecords.filter(staff => {
            const fullName = `${staff.first_name} ${staff.last_name}`;

            return [
                staff.employee_number,
                staff.staff_id,
                fullName,
                staff.department,
                staff.username,
                staff.email
            ].some(value =>
                String(value ?? '').toLowerCase().includes(searchTerm)
            );
        });

        recordCount.textContent =
            `${filtered.length} of ${staffRecords.length} staff member(s)`;

        if (filtered.length === 0) {
            tableBody.innerHTML = `
                <tr>
                    <td colspan="6">No staff records found.</td>
                </tr>
            `;
            return;
        }

        tableBody.innerHTML = filtered.map(staff => {
            const active = Number(staff.is_active) === 1;
            const status = staff.user_id
                ? (active ? 'Active' : 'Disabled')
                : 'No account';

            const statusClass = active ? 'active' : 'disabled';

            return `
                <tr>
                    <td>${escapeHTML(staff.employee_number || '—')}</td>

                    <td>
                        <strong>
                            ${escapeHTML(staff.first_name)} ${escapeHTML(staff.last_name)}
                        </strong>
                        <small style="display:block; opacity:.65; margin-top:4px;">
                            ${escapeHTML(staff.email || 'No email provided')}
                        </small>
                    </td>

                    <td>${escapeHTML(staff.department || '—')}</td>
                    <td>${escapeHTML(staff.username || '—')}</td>

                    <td>
                        <span class="staff-status ${statusClass}">
                            ${escapeHTML(status)}
                        </span>
                    </td>

                    <td>
                        <div class="staff-actions">
                            <button class="staff-edit"
                                data-edit="${staff.staff_id}" title="Edit">
                                <i class="fa-solid fa-pen"></i>
                            </button>

                            <button class="staff-delete"
                                data-delete="${staff.staff_id}" title="Delete">
                                <i class="fa-solid fa-trash"></i>
                            </button>
                        </div>
                    </td>
                </tr>
            `;
        }).join('');
    }

    function closeModal() {
        document.querySelector('.staff-modal-overlay')?.remove();
    }

    function openModal(staff = null) {
        closeModal();

        const editing = Boolean(staff);

        const overlay = document.createElement('div');
        overlay.className = 'staff-modal-overlay';

        overlay.innerHTML = `
            <div class="staff-modal">
                <div class="staff-modal-header">
                    <h2>${editing ? 'Edit Staff Account' : 'Add Staff Account'}</h2>

                    <button type="button" class="staff-modal-close"
                        id="closeStaffModal">&times;</button>
                </div>

                <form id="staffForm">
                    <div class="staff-form-grid">

                        <div class="staff-form-group">
                            <label>Staff ID / Employee Number *</label>
                            <input name="employee_number"
                                id="employeeNumber"
                                required
                                value="${escapeHTML(staff?.employee_number || '')}"
                                placeholder="2025300401">
                        </div>

                        <div class="staff-form-group">
                            <label>Department *</label>
                            <input name="department" required
                                value="${escapeHTML(staff?.department || '')}"
                                placeholder="e.g. Food Department">
                        </div>

                        <div class="staff-form-group">
                            <label>First Name *</label>
                            <input name="first_name" required
                                value="${escapeHTML(staff?.first_name || '')}"
                                placeholder="SpongeBob">
                        </div>

                        <div class="staff-form-group">
                            <label>Last Name *</label>
                            <input name="last_name" required
                                value="${escapeHTML(staff?.last_name || '')}"
                                placeholder="SquarePants">
                        </div>

                        <div class="staff-form-group">
                            <label>Email Address</label>
                            <input name="email" type="email"
                                value="${escapeHTML(staff?.email || '')}"
                                placeholder="staff@gmail.com">
                        </div>

                        <div class="staff-form-group">
                            <label>Contact Number</label>
                            <input name="contact_number"
                                value="${escapeHTML(staff?.contact_number || '')}"
                                placeholder="09XXXXXXXXX">
                        </div>

                        <div class="staff-form-group full-width">
                            <label>Username *</label>
                            <input name="username" id="staffUsername"
                                required
                                value="${escapeHTML(staff?.username || '')}"
                                placeholder="staff.2025300401">

                            <span class="staff-form-note">
                                Suggested format: staff.EmployeeNumber.
                                You can still change the username.
                            </span>
                        </div>

                        <div class="staff-form-group full-width">
                            <label>
                                Password ${editing
                                    ? '(Leave blank to keep current password)'
                                    : '*'}
                            </label>

                            <input name="password" type="password"
                                ${editing ? '' : 'required'}
                                minlength="8"
                                placeholder="${editing
                                    ? 'Optional new password'
                                    : 'At least 8 characters'}">

                            <span class="staff-form-note">
                                Login role will automatically be set to Staff.
                            </span>
                        </div>

                        ${editing ? `
                            <div class="staff-form-group full-width">
                                <label>Account Status</label>

                                <select name="is_active">
                                    <option value="1"
                                        ${Number(staff.is_active) === 1 ? 'selected' : ''}>
                                        Active
                                    </option>

                                    <option value="0"
                                        ${Number(staff.is_active) === 0 ? 'selected' : ''}>
                                        Disabled
                                    </option>
                                </select>
                            </div>
                        ` : ''}

                    </div>

                    <div class="staff-modal-actions">
                        <button type="button" class="staff-cancel"
                            id="cancelStaff">Cancel</button>

                        <button type="submit" class="staff-save" id="saveStaff">
                            ${editing ? 'Save Changes' : 'Create Staff'}
                        </button>
                    </div>
                </form>
            </div>
        `;

        document.body.appendChild(overlay);

        const employeeInput = overlay.querySelector('#employeeNumber');
        const usernameInput = overlay.querySelector('#staffUsername');

        // Automatically suggest username when adding a new staff member.
        if (!editing) {
            let lastSuggestion = '';

            employeeInput.addEventListener('input', () => {
                const employeeNumber = employeeInput.value.trim();
                const suggestion = employeeNumber
                    ? `staff.${employeeNumber}`
                    : '';

                if (
                    !usernameInput.value ||
                    usernameInput.value === lastSuggestion
                ) {
                    usernameInput.value = suggestion;
                }

                lastSuggestion = suggestion;
            });
        }

        overlay.querySelector('#closeStaffModal')
            .addEventListener('click', closeModal);

        overlay.querySelector('#cancelStaff')
            .addEventListener('click', closeModal);

        overlay.addEventListener('click', event => {
            if (event.target === overlay) closeModal();
        });

        overlay.querySelector('#staffForm')
            .addEventListener('submit', async event => {
                event.preventDefault();

                const form = event.currentTarget;
                const formData = new FormData(form);
                const payload = Object.fromEntries(formData.entries());

                if (editing && !payload.password) {
                    delete payload.password;
                }

                if (editing) {
                    payload.is_active = payload.is_active === '1';
                }

                const saveButton = form.querySelector('#saveStaff');
                saveButton.disabled = true;
                saveButton.textContent = 'Saving...';

                try {
                    const url = editing
                        ? `${API_URL}/${staff.staff_id}`
                        : API_URL;

                    await apiRequest(url, {
                        method: editing ? 'PUT' : 'POST',
                        body: JSON.stringify(payload)
                    });

                    alert(editing
                        ? 'Staff account updated successfully!'
                        : 'Staff member and login account created successfully!');

                    closeModal();
                    await loadStaff();

                } catch (error) {
                    alert(error.message);
                    saveButton.disabled = false;
                    saveButton.textContent = editing
                        ? 'Save Changes'
                        : 'Create Staff';
                }
            });
    }

    addButton.addEventListener('click', () => openModal());

    searchInput.addEventListener('input', renderStaff);

    tableBody.addEventListener('click', async event => {
        const editButton = event.target.closest('[data-edit]');
        const deleteButton = event.target.closest('[data-delete]');

        if (editButton) {
            const staff = staffRecords.find(
                item => Number(item.staff_id) === Number(editButton.dataset.edit)
            );

            if (staff) openModal(staff);
        }

        if (deleteButton) {
            const staff = staffRecords.find(
                item => Number(item.staff_id) === Number(deleteButton.dataset.delete)
            );

            if (!staff) return;

            const confirmed = confirm(
                `Delete ${staff.first_name} ${staff.last_name} and their login account?\n\nThis action cannot be undone.`
            );

            if (!confirmed) return;

            try {
                await apiRequest(`${API_URL}/${staff.staff_id}`, {
                    method: 'DELETE'
                });

                alert('Staff account deleted successfully!');
                await loadStaff();

            } catch (error) {
                alert(error.message);
            }
        }
    });

    if (menuToggle && sidebar) {
        menuToggle.addEventListener('click', () => {
            sidebar.classList.toggle('sidebar-open');
        });
    }

    loadStaff();
});
