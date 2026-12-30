
document.addEventListener('DOMContentLoaded', () => {
    const API_URL = `${window.EQUIPTRACK_API_BASE}/equipment`;
    const CATEGORY_URL = `${window.EQUIPTRACK_API_BASE}/categories`;

    const tableBody = document.querySelector('#dataTable tbody');
    const searchInput = document.getElementById('tableSearch');
    const recordCount = document.getElementById('recordCount');
    const addButton = document.getElementById('primaryAction');

    let equipment = [];
    let categories = [];
    let editingId = null;

    if (!tableBody) {
        console.error('Equipment: #dataTable tbody was not found.');
        return;
    }

    if (!addButton || !searchInput) {
        console.warn('Equipment: One or more page controls were not found.');
    }

    const style = document.createElement('style');

    style.textContent = `
        .equipment-modal-overlay {
            position: fixed;
            inset: 0;
            background: rgba(0,0,0,.65);
            display: flex;
            align-items: center;
            justify-content: center;
            z-index: 9999;
            padding: 20px;
            overflow-y: auto;
        }

        .equipment-modal {
            background: #20251f;
            color: #f3f4f6;
            width: 100%;
            max-width: 560px;
            max-height: 90vh;
            overflow-y: auto;
            border: 1px solid rgba(255,255,255,.1);
            border-radius: 14px;
            padding: 25px;
            box-shadow: 0 15px 45px rgba(0,0,0,.35);
        }

        .equipment-modal h2 {
            margin: 0 0 20px;
        }

        .equipment-modal .form-group {
            margin-bottom: 15px;
        }

        .equipment-modal label {
            display: block;
            margin-bottom: 7px;
            font-weight: 600;
        }

        .equipment-modal input,
        .equipment-modal textarea,
        .equipment-modal select {
            width: 100%;
            padding: 11px 12px;
            border: 1px solid #454d43;
            border-radius: 7px;
            background: #151a15;
            color: #f3f4f6;
            font: inherit;
            box-sizing: border-box;
        }

        .equipment-modal input:focus,
        .equipment-modal textarea:focus,
        .equipment-modal select:focus {
            outline: 1px solid #4ade80;
            border-color: #4ade80;
        }

        .equipment-modal textarea {
            resize: vertical;
            min-height: 85px;
        }

        .equipment-form-row {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 14px;
        }

        .equipment-modal-actions {
            display: flex;
            justify-content: flex-end;
            gap: 10px;
            margin-top: 22px;
        }

        .equipment-modal-actions button {
            border: 0;
            border-radius: 7px;
            padding: 10px 18px;
            cursor: pointer;
            font: inherit;
        }

        .equipment-cancel {
            background: #374151;
            color: white;
        }

        .equipment-save {
            background: #16a34a;
            color: white;
            font-weight: 600;
        }

        .equipment-save:disabled {
            opacity: .6;
            cursor: not-allowed;
        }

        .equipment-action-btn {
            border: 0;
            border-radius: 5px;
            padding: 7px 10px;
            margin: 2px;
            cursor: pointer;
        }

        .equipment-edit {
            background: #1e3a5f;
            color: #93c5fd;
        }

        .equipment-adjust {
            background: #51451f;
            color: #facc15;
        }

        .equipment-status {
            display: inline-block;
            padding: 5px 9px;
            border-radius: 20px;
            font-size: 12px;
            font-weight: 600;
        }

        .equipment-status.available {
            background: rgba(34,197,94,.15);
            color: #4ade80;
        }

        .equipment-status.unavailable {
            background: rgba(239,68,68,.15);
            color: #f87171;
        }

        .equipment-status.maintenance {
            background: rgba(245,158,11,.15);
            color: #fbbf24;
        }

        .equipment-empty {
            text-align: center;
            padding: 25px;
            color: #999;
        }

        .equipment-code {
            font-family: monospace;
            color: var(--green, #4ade80);
        }

        @media (max-width: 550px) {
            .equipment-form-row {
                grid-template-columns: 1fr;
                gap: 0;
            }
        }
    `;

    document.head.appendChild(style);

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

        const isFormData = options.body instanceof FormData;

        const response = await fetch(url, {
            ...options,
            headers: {
                ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
                Authorization: `Bearer ${token}`,
                ...(options.headers || {})
            }
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.message || 'Something went wrong.');
        }

        return data;
    }

    async function loadEquipment() {
        try {
            const [equipmentData, categoryData] = await Promise.all([
                apiRequest(API_URL),
                apiRequest(CATEGORY_URL)
            ]);

            equipment = equipmentData.equipment || [];
            categories = categoryData.categories || [];

            renderEquipment();

        } catch (error) {
            console.error('Load equipment error:', error);

            tableBody.innerHTML = `
                <tr>
                    <td colspan="8" class="equipment-empty">
                        ${escapeHTML(error.message)}
                    </td>
                </tr>
            `;

            if (recordCount) {
                recordCount.textContent = 'Unable to load records';
            }
        }
    }

    function renderEquipment() {
        const search = searchInput
            ? searchInput.value.trim().toLowerCase()
            : '';

        const filtered = equipment.filter(item =>
            String(item.equipment_id).includes(search) ||
            String(item.equipment_name || '').toLowerCase().includes(search) ||
            String(item.category_name || '').toLowerCase().includes(search) ||
            String(item.equipment_status || '').toLowerCase().includes(search)
        );

        if (recordCount) {
            recordCount.textContent =
                `${filtered.length} ${filtered.length === 1 ? 'equipment record' : 'equipment records'}`;
        }

        if (filtered.length === 0) {
            tableBody.innerHTML = `
                <tr>
                    <td colspan="8" class="equipment-empty">
                        No equipment records found.
                    </td>
                </tr>
            `;
            return;
        }

        tableBody.innerHTML = filtered.map(item => {
            const status = String(item.equipment_status || '').toLowerCase();

            return `
                <tr>
                    <td>
                        <span class="equipment-code">
                            EQ-${String(item.equipment_id).padStart(3, '0')}
                        </span>
                    </td>

                    <td>
    <a
        href="../equipment-details.html?id=${Number(item.equipment_id)}"
        style="display:inline-flex;align-items:center;gap:10px;color:inherit;text-decoration:none;font-weight:600;">
        ${item.image_url
            ? `<img src="${escapeHTML((String(item.image_url).startsWith('http') ? item.image_url : window.EQUIPTRACK_API_BASE.replace(/\/api\/?$/, '') + item.image_url))}" alt="" style="width:42px;height:42px;object-fit:cover;border-radius:7px;">`
            : `<span style="width:42px;height:42px;display:grid;place-items:center;background:#26372a;border-radius:7px;"><i class="fa-solid fa-box"></i></span>`
        }
        <span>${escapeHTML(item.equipment_name)}</span>
    </a>
</td>

                    <td>${escapeHTML(item.category_name)}</td>

                    <td>${Number(item.total_quantity)}</td>

                    <td>
                        <span class="${Number(item.available_quantity) > 0 ? 'availability' : 'availability zero'}">
                            ${Number(item.available_quantity)}
                        </span>
                    </td>

                    <td><strong>\u20B1${Number(item.rental_rate || 0).toFixed(2)}</strong> / day</td>

                    <td>
                        <span class="equipment-status ${escapeHTML(status)}">
                            ${escapeHTML(item.equipment_status)}
                        </span>
                    </td>

                    <td>
                        <button
                            class="equipment-action-btn equipment-edit"
                            data-action="edit"
                            data-id="${Number(item.equipment_id)}"
                            title="Edit equipment">
                            <i class="fa-solid fa-pen"></i>
                        </button>

                        <button
                            class="equipment-action-btn equipment-adjust"
                            data-action="adjust"
                            data-id="${Number(item.equipment_id)}"
                            title="Adjust inventory">
                            <i class="fa-solid fa-boxes-stacked"></i>
                        </button>
                    </td>
                </tr>
            `;
        }).join('');
    }

    function openModal(item = null) {
        editingId = item ? Number(item.equipment_id) : null;

        const categoryOptions = categories.map(category => `
            <option
                value="${Number(category.category_id)}"
                ${item && Number(item.category_id) === Number(category.category_id) ? 'selected' : ''}>
                ${escapeHTML(category.category_name)}
            </option>
        `).join('');

        const overlay = document.createElement('div');
        overlay.className = 'equipment-modal-overlay';
        overlay.id = 'equipmentModal';

        overlay.innerHTML = `
            <div class="equipment-modal">
                <h2>${item ? 'Edit Equipment' : 'Add Equipment'}</h2>

                <form id="equipmentForm">

                    <div class="form-group">
                        <label for="equipmentName">Equipment Name *</label>
                        <input
                            type="text"
                            id="equipmentName"
                            maxlength="150"
                            placeholder="Enter equipment name"
                            value="${escapeHTML(item?.equipment_name || '')}"
                            required>
                    </div>

                    <div class="form-group">
                        <label for="equipmentCategory">Category *</label>
                        <select id="equipmentCategory" required>
                            <option value="">Select category</option>
                            ${categoryOptions}
                        </select>
                    </div>

                    <div class="form-group">
                        <label for="equipmentDescription">Description</label>
                        <textarea
                            id="equipmentDescription"
                            placeholder="Enter equipment description">${escapeHTML(item?.description || '')}</textarea>
                    </div>

                    <div class="equipment-form-row">
                        <div class="form-group">
                            <label for="totalQuantity">Total Quantity *</label>
                            <input
                                type="number"
                                id="totalQuantity"
                                min="0"
                                step="1"
                                ${item ? "readonly" : ""}
                                value="${item ? Number(item.total_quantity) : 1}"
                                required>
                        </div>

                        <div class="form-group">
                            <label for="availableQuantity">Available Quantity *</label>
                            <input
                                type="number"
                                id="availableQuantity"
                                min="0"
                                step="1"
                                ${item ? "readonly" : ""}
                                value="${item ? Number(item.available_quantity) : 1}"
                                required>
                        </div>
                    </div>
                    <div class="form-group">
                        <label for="rentalRate">Rental Rate per Day (\u20B1) *</label>
                        <input
                            type="number"
                            id="rentalRate"
                            min="0"
                            max="99999999.99"
                            step="0.01"
                            value="${item ? Number(item.rental_rate || 0).toFixed(2) : '0.00'}"
                            required>
                    </div>


                    <div class="form-group">
                        <label for="equipmentImage">Equipment Image (Optional)</label>
                        <input
                            type="file"
                            id="equipmentImage"
                            accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp">
                        <small>JPG, PNG, or WEBP. Maximum file size: 5 MB. Choose another image to replace the existing one.</small>
                        <img
                            id="equipmentImagePreview"
                            src="${item?.image_url ? (String(item.image_url).startsWith('http') ? item.image_url : `${window.EQUIPTRACK_API_BASE.replace(/\/api\/?$/, '')}${item.image_url}`) : ''}"
                            alt="Equipment image preview"
                            style="display: ${item?.image_url ? 'block' : 'none'}; max-width: 220px; max-height: 160px; object-fit: contain; margin-top: 12px; border-radius: 8px;">
                    </div>
                    <div class="form-group">
                        <label for="equipmentStatus">Equipment Status *</label>
                        <select id="equipmentStatus" required>
                            <option value="Available" ${item?.equipment_status === 'Available' ? 'selected' : ''}>Available</option>
                            <option value="Unavailable" ${item?.equipment_status === 'Unavailable' ? 'selected' : ''}>Unavailable</option>
                            <option value="Maintenance" ${item?.equipment_status === 'Maintenance' ? 'selected' : ''}>Maintenance</option>
                        </select>
                    </div>

                    <div class="equipment-modal-actions">
                        <button type="button" class="equipment-cancel" id="cancelEquipment">
                            Cancel
                        </button>

                        <button type="submit" class="equipment-save">
                            ${item ? 'Save Changes' : 'Add Equipment'}
                        </button>
                    </div>

                </form>
            </div>
        `;

        document.body.appendChild(overlay);

        const imageInput = document.getElementById('equipmentImage');
        const imagePreview = document.getElementById('equipmentImagePreview');

        imageInput.addEventListener('change', () => {
            const file = imageInput.files[0];

            if (!file) return;

            const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];

            if (!allowedTypes.includes(file.type)) {
                alert('Only JPG, PNG, and WEBP images are allowed.');
                imageInput.value = '';
                return;
            }

            if (file.size > 5 * 1024 * 1024) {
                alert('Image size must not exceed 5 MB.');
                imageInput.value = '';
                return;
            }

            imagePreview.src = URL.createObjectURL(file);
            imagePreview.style.display = 'block';
        });

        document.getElementById('equipmentName').focus();

        document.getElementById('cancelEquipment')
            .addEventListener('click', closeModal);

        overlay.addEventListener('click', event => {
            if (event.target === overlay) {
                closeModal();
            }
        });

        document.getElementById('equipmentForm')
            .addEventListener('submit', saveEquipment);
    }

    function closeModal() {
        document.getElementById('equipmentModal')?.remove();
        editingId = null;
    }

    async function saveEquipment(event) {
        event.preventDefault();

        const equipment_name =
            document.getElementById('equipmentName').value.trim();

        const category_id =
            Number(document.getElementById('equipmentCategory').value);

        const description =
            document.getElementById('equipmentDescription').value.trim();

        const total_quantity =
            Number(document.getElementById('totalQuantity').value);

        const available_quantity =
            Number(document.getElementById('availableQuantity').value);

        const equipment_status =
            document.getElementById('equipmentStatus').value;

        const rental_rate =
            document.getElementById('rentalRate').value.trim();

        const wasEditing = editingId !== null;

        if (!equipment_name || !category_id) {
            alert('Please complete the equipment name and category.');
            return;
        }

        if (!wasEditing && (
            !Number.isInteger(total_quantity) ||
            !Number.isInteger(available_quantity) ||
            total_quantity < 0 ||
            available_quantity < 0 ||
            available_quantity > total_quantity
        )) {
            alert('Please enter valid quantities. Available quantity cannot exceed total quantity.');
            return;
        }

        if (
            !/^\d+(\.\d{1,2})?$/.test(rental_rate) ||
            !Number.isFinite(Number(rental_rate)) ||
            Number(rental_rate) > 99999999.99
        ) {
            alert('Enter a valid rental rate with up to two decimal places.');
            return;
        }


        const url = wasEditing
            ? `${API_URL}/${editingId}`
            : API_URL;

        const method = wasEditing ? 'PUT' : 'POST';

        const submitButton = document.querySelector('.equipment-save');

        submitButton.disabled = true;
        submitButton.textContent = 'Saving...';

        try {
            const data = await apiRequest(url, {
                method,
                body: JSON.stringify({
                    category_id,
                    equipment_name,
                    description,
                    ...(!wasEditing ? {
                        total_quantity,
                        available_quantity
                    } : {}),
                    equipment_status,
                    rental_rate: Number(rental_rate)
                })
            });

                        const equipmentId = wasEditing
                ? editingId
                : Number(data.equipmentId);

            const imageFile = document.getElementById('equipmentImage')?.files?.[0];

            if (imageFile) {
                const formData = new FormData();
                formData.append('image', imageFile);

                try {
                    await apiRequest(`${API_URL}/${equipmentId}/image`, {
                        method: 'POST',
                        body: formData
                    });
                } catch (imageError) {
                    closeModal();
                    alert(`${data.message}\n\nHowever, the image upload failed: ${imageError.message}`);
                    await loadEquipment();
                    return;
                }
            }

            closeModal();

            alert(data.message);

            await loadEquipment();

        } catch (error) {
            alert(error.message);

            if (submitButton.isConnected) {
                submitButton.disabled = false;
                submitButton.textContent = wasEditing
                    ? 'Save Changes'
                    : 'Add Equipment';
            }
        }
    }

    function openAdjustmentModal(item) {
        if (!item) return;

        const overlay = document.createElement('div');
        overlay.className = 'equipment-modal-overlay';
        overlay.id = 'equipmentAdjustmentModal';

        overlay.innerHTML = `
            <div class="equipment-modal">
                <h2>Adjust Inventory</h2>

                <p><strong>${escapeHTML(item.equipment_name)}</strong></p>

                <p>
                    Total Quantity: ${Number(item.total_quantity)}<br>
                    Available Quantity: ${Number(item.available_quantity)}
                </p>

                <form id="equipmentAdjustmentForm">
                    <div class="form-group">
                        <label for="adjustmentType">Adjustment Type *</label>
                        <select id="adjustmentType" required>
                            <option value="Increase">Increase inventory</option>
                            <option value="Decrease">Decrease inventory</option>
                        </select>
                    </div>

                    <div class="form-group">
                        <label for="adjustmentQuantity">Quantity *</label>
                        <input
                            type="number"
                            id="adjustmentQuantity"
                            min="1"
                            step="1"
                            placeholder="Enter quantity"
                            required>
                    </div>

                    <div class="form-group">
                        <label for="adjustmentReason">Reason *</label>
                        <textarea
                            id="adjustmentReason"
                            maxlength="500"
                            placeholder="Explain why this inventory adjustment is needed"
                            required></textarea>
                    </div>

                    <div class="equipment-modal-actions">
                        <button
                            type="button"
                            class="equipment-cancel"
                            id="cancelAdjustment">
                            Cancel
                        </button>

                        <button type="submit" class="equipment-save">
                            Save Adjustment
                        </button>
                    </div>
                </form>
            </div>
        `;

        document.body.appendChild(overlay);

        const form = document.getElementById('equipmentAdjustmentForm');
        const submitButton = form.querySelector('.equipment-save');

        document.getElementById('cancelAdjustment')
            .addEventListener('click', () => overlay.remove());

        overlay.addEventListener('click', event => {
            if (event.target === overlay) {
                overlay.remove();
            }
        });

        form.addEventListener('submit', async event => {
            event.preventDefault();

            const adjustmentType =
                document.getElementById('adjustmentType').value;

            const quantity =
                Number(document.getElementById('adjustmentQuantity').value);

            const reason =
                document.getElementById('adjustmentReason').value.trim();

            if (!Number.isInteger(quantity) || quantity < 1) {
                alert('Enter a valid whole-number quantity greater than zero.');
                return;
            }

            if (!reason) {
                alert('Please provide a reason for this adjustment.');
                return;
            }

            submitButton.disabled = true;
            submitButton.textContent = 'Saving...';

            try {
                const data = await apiRequest(
                    `${API_URL}/${Number(item.equipment_id)}/adjust-inventory`,
                    {
                        method: 'POST',
                        body: JSON.stringify({
                            adjustmentType,
                            quantity,
                            reason
                        })
                    }
                );

                overlay.remove();

                const inventory = data.inventory;

                alert(
                    `${data.message}\n\n` +
                    `Total: ${inventory.totalBefore} → ${inventory.totalAfter}\n` +
                    `Available: ${inventory.availableBefore} → ${inventory.availableAfter}`
                );

                await loadEquipment();

            } catch (error) {
                alert(error.message);

                if (submitButton.isConnected) {
                    submitButton.disabled = false;
                    submitButton.textContent = 'Save Adjustment';
                }
            }
        });
    }
    if (addButton) {
        addButton.addEventListener('click', () => {
            if (categories.length === 0) {
                alert('No categories are available. Please add a category first.');
                return;
            }

            openModal();
        });
    }

    if (searchInput) {
        searchInput.addEventListener('input', renderEquipment);
    }

    tableBody.addEventListener('click', event => {
        const button = event.target.closest('button[data-action]');

        if (!button) return;

        const id = Number(button.dataset.id);
        const action = button.dataset.action;

        if (action === 'edit') {
            const item = equipment.find(record =>
                Number(record.equipment_id) === id
            );

            if (item) {
                openModal(item);
            }
        }

        if (action === 'adjust') {
            const item = equipment.find(record =>
                Number(record.equipment_id) === id
            );

            if (item) {
                openAdjustmentModal(item);
            }
        }
    });

    async function initializeEquipmentPage() {
        await loadEquipment();

        const requestedId = Number(
            new URLSearchParams(window.location.search).get('edit')
        );

        if (!Number.isInteger(requestedId) || requestedId <= 0) return;

        const item = equipment.find(
            record => Number(record.equipment_id) === requestedId
        );

        if (item) {
            openModal(item);
        } else {
            console.warn('Requested equipment record was not found.');
        }
    }

    initializeEquipmentPage();

    console.info('EquipTrack Equipment Inventory module initialized.');
});
