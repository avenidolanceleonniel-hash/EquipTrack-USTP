document.addEventListener('DOMContentLoaded', () => {
    const API = `${window.EQUIPTRACK_API_BASE}/student`;

    const grid = document.getElementById('equipmentGrid');
    const search = document.getElementById('equipmentSearch');
    const count = document.getElementById('equipmentCount');

    let equipment = [];

    function escapeHTML(value) {
        return String(value ?? '').replace(/[&<>"']/g, character => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#39;'
        })[character]);
    }

    async function apiRequest(url, options = {}) {
        const token = sessionStorage.getItem('equiptrack_token');

        if (!token) {
            throw new Error('Your session has expired. Please log in again.');
        }

        const response = await fetch(url, {
            ...options,
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
                ...(options.headers || {})
            }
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

    function renderEquipment() {
        const term = search.value.trim().toLowerCase();

        const filtered = equipment.filter(item => [
            item.equipment_name,
            item.category_name,
            item.description
        ].join(' ').toLowerCase().includes(term));

        count.textContent =
            `${filtered.length} of ${equipment.length} equipment item(s)`;

        if (!filtered.length) {
            grid.innerHTML = `
                <div class="student-equipment-empty">
                    <h3>No equipment found</h3>
                    <p>Try another search term.</p>
                </div>
            `;
            return;
        }

        const groups = {};

        filtered.forEach(item => {
            const category = item.category_name || 'Uncategorized';

            if (!groups[category]) {
                groups[category] = [];
            }

            groups[category].push(item);
        });

        const sortedCategories = Object.keys(groups).sort((a, b) =>
            a.localeCompare(b)
        );

        grid.innerHTML = sortedCategories.map(category => {
            const items = groups[category];

            return `
                <section class="equipment-category">
                    <div class="equipment-category-heading">
                        <h3>${escapeHTML(category)}</h3>
                        <span class="equipment-category-count">
                            ${items.length} item(s)
                        </span>
                    </div>

                    <div class="student-equipment-grid">
                        ${items.map(item => {
                            const available = Number(item.available_quantity);
                            const isAvailable =
                                item.equipment_status === 'Available' &&
                                available > 0;

                            return `
                                <article class="student-equipment-card">
                                    <h4>${escapeHTML(item.equipment_name)}</h4>

                                    <p>
                                        ${escapeHTML(
                                            item.description ||
                                            'No description provided.'
                                        )}
                                    </p>

                                    <div class="student-equipment-meta">
                                        <span>
                                            Available: <strong>${available}</strong>
                                        </span>

                                        <span class="student-availability ${
                                            isAvailable ? '' : 'unavailable'
                                        }">
                                            ${isAvailable ? 'Available' : 'Unavailable'}
                                        </span>
                                    </div>

                                    <div class="student-rental-rate">
                                        <span>Rental Rate</span>
                                        <strong>${escapeHTML(
                                            new Intl.NumberFormat('en-PH', {
                                                style: 'currency',
                                                currency: 'PHP'
                                            }).format(Number(item.rental_rate) || 0)
                                        )} / day</strong>
                                    </div>

                                    <button
                                        type="button"
                                        class="student-request-btn"
                                        data-id="${Number(item.equipment_id)}"
                                        ${isAvailable ? '' : 'disabled'}>
                                        ${isAvailable
                                            ? 'Request Equipment'
                                            : 'Not Available'}
                                    </button>
                                </article>
                            `;
                        }).join('')}
                    </div>
                </section>
            `;
        }).join('');
    }

    function openRequestModal(item) {
        const today = new Date();

        const localToday = [
            today.getFullYear(),
            String(today.getMonth() + 1).padStart(2, '0'),
            String(today.getDate()).padStart(2, '0')
        ].join('-');

        const overlay = document.createElement('div');
        overlay.className = 'request-modal-overlay';
        overlay.id = 'studentRequestModal';

        overlay.innerHTML = `
            <div class="request-modal">
                <h2>Request Equipment</h2>
                <p>${escapeHTML(item.equipment_name)}</p>
                <p>Available quantity: ${Number(item.available_quantity)}</p>

                <form id="studentRequestForm">
                    <div class="form-group">
                        <label for="requestQuantity">Quantity *</label>
                        <input
                            type="number"
                            id="requestQuantity"
                            min="1"
                            max="${Number(item.available_quantity)}"
                            value="1"
                            required>
                    </div>

                    <div class="form-group">
                        <label for="requestPurpose">Purpose *</label>
                        <textarea
                            id="requestPurpose"
                            maxlength="500"
                            placeholder="Why do you need this equipment?"
                            required></textarea>
                    </div>

                    <div class="form-group">
                        <label for="requestedDate">Borrow Date *</label>
                        <input
                            type="date"
                            id="requestedDate"
                            value="${localToday}"
                            min="${localToday}"
                            required>
                    </div>

                    <div class="form-group">
                        <label for="dueDate">Due Date *</label>
                        <input
                            type="date"
                            id="dueDate"
                            min="${localToday}"
                            required>
                    </div>

                    <div class="form-group">
                        <label for="requestRemarks">Additional Remarks</label>
                        <textarea
                            id="requestRemarks"
                            maxlength="500"
                            placeholder="Optional remarks"></textarea>
                    </div>

                    <div class="request-modal-actions">
                        <button type="button" class="request-cancel"
                            id="cancelStudentRequest">Cancel</button>

                        <button type="submit" class="request-submit">
                            Submit Request
                        </button>
                    </div>
                </form>
            </div>
        `;

        document.body.appendChild(overlay);

        const borrowDate = overlay.querySelector('#requestedDate');
        const dueDate = overlay.querySelector('#dueDate');

        borrowDate.addEventListener('change', () => {
            dueDate.min = borrowDate.value;

            if (dueDate.value && dueDate.value < borrowDate.value) {
                dueDate.value = '';
            }
        });

        overlay.querySelector('#cancelStudentRequest')
            .addEventListener('click', closeRequestModal);

        overlay.addEventListener('click', event => {
            if (event.target === overlay) closeRequestModal();
        });

        overlay.querySelector('#studentRequestForm')
            .addEventListener('submit', event => submitRequest(event, item));
    }

    function closeRequestModal() {
        document.getElementById('studentRequestModal')?.remove();
    }

    async function submitRequest(event, item) {
        event.preventDefault();

        const quantity = Number(
            document.getElementById('requestQuantity').value
        );

        const purpose =
            document.getElementById('requestPurpose').value.trim();

        const requestedDate =
            document.getElementById('requestedDate').value;

        const dueDate =
            document.getElementById('dueDate').value;

        const remarks =
            document.getElementById('requestRemarks').value.trim();

        if (
            !Number.isInteger(quantity) ||
            quantity <= 0 ||
            quantity > Number(item.available_quantity)
        ) {
            alert('Please enter a valid quantity within the available stock.');
            return;
        }

        if (!purpose || !requestedDate || !dueDate || dueDate < requestedDate) {
            alert('Please complete the required fields and check your dates.');
            return;
        }

        const submitButton = document.querySelector('.request-submit');
        submitButton.disabled = true;
        submitButton.textContent = 'Submitting...';

        try {
            const result = await apiRequest(`${API}/borrowing`, {
                method: 'POST',
                body: JSON.stringify({
                    purpose,
                    requested_date: requestedDate,
                    due_date: dueDate,
                    remarks,
                    items: [{
                        equipment_id: Number(item.equipment_id),
                        quantity_requested: quantity
                    }]
                })
            });

            closeRequestModal();
            alert(result.message || 'Borrowing request submitted successfully.');

        } catch (error) {
            alert(error.message);
            submitButton.disabled = false;
            submitButton.textContent = 'Submit Request';
        }
    }

    grid.addEventListener('click', event => {
        const button = event.target.closest('.student-request-btn');

        if (!button || button.disabled) return;

        const id = Number(button.dataset.id);

        const item = equipment.find(
            record => Number(record.equipment_id) === id
        );

        if (item) openRequestModal(item);
    });

    search.addEventListener('input', renderEquipment);

    async function loadEquipment() {
        try {
            const result = await apiRequest(`${API}/equipment`);

            equipment = Array.isArray(result.equipment)
                ? result.equipment
                : [];

            renderEquipment();

        } catch (error) {
            console.error('Student equipment error:', error);

            grid.innerHTML = `
                <div class="student-equipment-empty">
                    <h3>Unable to load equipment</h3>
                    <p>${escapeHTML(error.message)}</p>
                </div>
            `;

            count.textContent = 'Unable to load equipment';
        }
    }

    loadEquipment();
});

