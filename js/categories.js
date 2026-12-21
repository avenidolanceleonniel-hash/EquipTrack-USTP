
document.addEventListener('DOMContentLoaded', () => {
    const API_URL = `${window.EQUIPTRACK_API_BASE}/categories`;

    const tableBody = document.querySelector('#dataTable tbody');
    const searchInput = document.getElementById('tableSearch');
    const recordCount = document.getElementById('recordCount');
    const addButton = document.getElementById('primaryAction');

    let categories = [];
    let editingId = null;

    // Check required HTML elements
    if (!tableBody) {
        console.error('Categories: #dataTable tbody was not found.');
        return;
    }

    if (!addButton) {
        console.warn('Categories: Add Category button was not found.');
    }

    if (!searchInput) {
        console.warn('Categories: Search input was not found.');
    }

    // Modal styling
    const style = document.createElement('style');

    style.textContent = `
        .category-modal-overlay {
            position: fixed;
            inset: 0;
            background: rgba(0,0,0,.6);
            display: flex;
            align-items: center;
            justify-content: center;
            z-index: 9999;
            padding: 20px;
        }

        .category-modal {
            background: var(--panel-bg, #fff);
            color: var(--text-color, #222);
            width: 100%;
            max-width: 500px;
            border-radius: 14px;
            padding: 25px;
            box-shadow: 0 15px 45px rgba(0,0,0,.25);
        }

        .category-modal h2 {
            margin: 0 0 20px;
        }

        .category-modal .form-group {
            margin-bottom: 16px;
        }

        .category-modal label {
            display: block;
            margin-bottom: 7px;
            font-weight: 600;
        }

        .category-modal input,
        .category-modal textarea {
            width: 100%;
            padding: 11px 12px;
            border: 1px solid #ccc;
            border-radius: 7px;
            font: inherit;
            box-sizing: border-box;
        }

        .category-modal textarea {
            resize: vertical;
            min-height: 100px;
        }

        .category-modal-actions {
            display: flex;
            justify-content: flex-end;
            gap: 10px;
            margin-top: 20px;
        }

        .category-modal-actions button {
            border: 0;
            border-radius: 7px;
            padding: 10px 18px;
            cursor: pointer;
            font: inherit;
        }

        .category-cancel {
            background: #e5e7eb;
            color: #222;
        }

        .category-save {
            background: #2563eb;
            color: white;
        }

        .category-action-btn {
            border: 0;
            border-radius: 5px;
            padding: 7px 10px;
            margin: 2px;
            cursor: pointer;
        }

        .category-edit {
            background: #e0edff;
            color: #1d4ed8;
        }

        .category-delete {
            background: #fee2e2;
            color: #b91c1c;
        }

        .category-empty {
            text-align: center;
            padding: 25px;
            color: #888;
        }
    `;

    document.head.appendChild(style);

    // Escape HTML values
    function escapeHTML(value) {
        return String(value ?? '').replace(/[&<>"']/g, character => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#39;'
        })[character]);
    }

    // API request helper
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

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.message || 'Something went wrong.');
        }

        return data;
    }

    // Load categories from MySQL
    async function loadCategories() {
        try {
            const data = await apiRequest(API_URL);

            categories = data.categories || [];

            renderCategories();

        } catch (error) {
            console.error('Load categories error:', error);

            tableBody.innerHTML = `
                <tr>
                    <td colspan="5" class="category-empty">
                        ${escapeHTML(error.message)}
                    </td>
                </tr>
            `;

            if (recordCount) {
                recordCount.textContent = 'Unable to load records';
            }
        }
    }

    // Render category table
    function renderCategories() {
        const search = searchInput
            ? searchInput.value.trim().toLowerCase()
            : '';

        const filtered = categories.filter(category =>
            String(category.category_name || '').toLowerCase().includes(search) ||
            String(category.description || '').toLowerCase().includes(search)
        );

        if (recordCount) {
            recordCount.textContent =
                `${filtered.length} ${filtered.length === 1 ? 'category' : 'categories'}`;
        }

        if (filtered.length === 0) {
            tableBody.innerHTML = `
                <tr>
                    <td colspan="5" class="category-empty">
                        No categories found.
                    </td>
                </tr>
            `;
            return;
        }

        tableBody.innerHTML = filtered.map(category => `
            <tr>
                <td>${escapeHTML(category.category_id)}</td>
                <td><strong>${escapeHTML(category.category_name)}</strong></td>
                <td>${escapeHTML(category.description || '—')}</td>
                <td>${Number(category.equipment_count) || 0}</td>
                <td>
                    <button
                        class="category-action-btn category-edit"
                        data-action="edit"
                        data-id="${Number(category.category_id)}"
                        title="Edit category">
                        <i class="fa-solid fa-pen"></i>
                    </button>

                    <button
                        class="category-action-btn category-delete"
                        data-action="delete"
                        data-id="${Number(category.category_id)}"
                        title="Delete category">
                        <i class="fa-solid fa-trash"></i>
                    </button>
                </td>
            </tr>
        `).join('');
    }

    // Open Add/Edit modal
    function openModal(category = null) {
        editingId = category ? category.category_id : null;

        const overlay = document.createElement('div');
        overlay.className = 'category-modal-overlay';
        overlay.id = 'categoryModal';

        overlay.innerHTML = `
            <div class="category-modal">
                <h2>${category ? 'Edit Category' : 'Add Category'}</h2>

                <form id="categoryForm">
                    <div class="form-group">
                        <label for="categoryName">Category Name *</label>

                        <input
                            type="text"
                            id="categoryName"
                            maxlength="100"
                            placeholder="Enter category name"
                            required
                            value="${escapeHTML(category?.category_name || '')}"
                        >
                    </div>

                    <div class="form-group">
                        <label for="categoryDescription">Description</label>

                        <textarea
                            id="categoryDescription"
                            placeholder="Enter category description"
                        >${escapeHTML(category?.description || '')}</textarea>
                    </div>

                    <div class="category-modal-actions">
                        <button
                            type="button"
                            class="category-cancel"
                            id="cancelCategory">
                            Cancel
                        </button>

                        <button type="submit" class="category-save">
                            ${category ? 'Save Changes' : 'Add Category'}
                        </button>
                    </div>
                </form>
            </div>
        `;

        document.body.appendChild(overlay);

        document.getElementById('categoryName').focus();

        document.getElementById('cancelCategory')
            .addEventListener('click', closeModal);

        overlay.addEventListener('click', event => {
            if (event.target === overlay) {
                closeModal();
            }
        });

        document.getElementById('categoryForm')
            .addEventListener('submit', saveCategory);
    }

    // Close modal
    function closeModal() {
        document.getElementById('categoryModal')?.remove();
        editingId = null;
    }

    // Save category
    async function saveCategory(event) {
        event.preventDefault();

        const category_name =
            document.getElementById('categoryName').value.trim();

        const description =
            document.getElementById('categoryDescription').value.trim();

        if (!category_name) {
            alert('Please enter a category name.');
            return;
        }

        const wasEditing = editingId !== null;

        const url = wasEditing
            ? `${API_URL}/${editingId}`
            : API_URL;

        const method = wasEditing ? 'PUT' : 'POST';

        const submitButton = document.querySelector('.category-save');

        submitButton.disabled = true;
        submitButton.textContent = 'Saving...';

        try {
            const data = await apiRequest(url, {
                method,
                body: JSON.stringify({
                    category_name,
                    description
                })
            });

            closeModal();

            alert(data.message);

            await loadCategories();

        } catch (error) {
            alert(error.message);

            if (submitButton.isConnected) {
                submitButton.disabled = false;
                submitButton.textContent = wasEditing
                    ? 'Save Changes'
                    : 'Add Category';
            }
        }
    }

    // Delete category
    async function deleteCategory(id) {
        const category = categories.find(item =>
            Number(item.category_id) === Number(id)
        );

        if (!category) return;

        const confirmed = confirm(
            `Are you sure you want to delete "${category.category_name}"?`
        );

        if (!confirmed) return;

        try {
            const data = await apiRequest(`${API_URL}/${id}`, {
                method: 'DELETE'
            });

            alert(data.message);

            await loadCategories();

        } catch (error) {
            alert(error.message);
        }
    }

    // Add button event
    if (addButton) {
        addButton.addEventListener('click', () => openModal());
    }

    // Search event
    if (searchInput) {
        searchInput.addEventListener('input', renderCategories);
    }

    // Edit/Delete table events
    tableBody.addEventListener('click', event => {
        const button = event.target.closest('button[data-action]');

        if (!button) return;

        const id = Number(button.dataset.id);
        const action = button.dataset.action;

        if (action === 'edit') {
            const category = categories.find(item =>
                Number(item.category_id) === id
            );

            if (category) {
                openModal(category);
            }
        }

        if (action === 'delete') {
            deleteCategory(id);
        }
    });

    // Initial loading
    loadCategories();

    console.info('EquipTrack Categories module initialized.');
});
