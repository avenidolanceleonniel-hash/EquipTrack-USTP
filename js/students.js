
document.addEventListener('DOMContentLoaded', () => {
    const API = `${window.EQUIPTRACK_API_BASE}/students`;
    const token = () => sessionStorage.getItem('equiptrack_token');

    const tableBody = document.querySelector('#dataTable tbody');
    const search = document.getElementById('tableSearch');
    const count = document.getElementById('recordCount');
    const addButton = document.getElementById('primaryAction');

    let students = [];
    let editingId = null;

    const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, char => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    })[char]);

    async function request(url = API, options = {}) {
        const response = await fetch(url, {
            ...options,
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token()}`,
                ...(options.headers || {})
            }
        });

        const data = await response.json();

        if (response.status === 401 || response.status === 403) {
            alert(data.message || 'Your session has expired or you do not have permission.');
            window.location.href = '../login.html';
            throw new Error(data.message || 'Access denied.');
        }

        if (!response.ok) {
            throw new Error(data.message || 'Request failed.');
        }

        return data;
    }

    function renderStudents() {
        const term = search.value.trim().toLowerCase();

        const filtered = students.filter(student => {
            const text = [
                student.student_number,
                student.first_name,
                student.middle_name,
                student.last_name,
                student.course,
                student.year_level,
                student.section,
                student.email,
                student.contact_number
            ].join(' ').toLowerCase();

            return text.includes(term);
        });

        tableBody.innerHTML = filtered.map(student => {
            const fullName = [
                student.first_name,
                student.middle_name,
                student.last_name
            ].filter(Boolean).join(' ');

            return `
                <tr>
                    <td>${escapeHTML(student.student_number)}</td>

                    <td>
                        <strong>${escapeHTML(fullName)}</strong>
                        <small style="display:block; opacity:.65; margin-top:4px;">
                            ${escapeHTML(student.email || 'No email provided')}
                        </small>
                    </td>

                    <td>${escapeHTML(student.course || '—')}</td>
                    <td>${escapeHTML(student.year_level || '—')}</td>
                    <td>${escapeHTML(student.contact_number || '—')}</td>

                    <td>
                        <span class="status-badge status-active">Active</span>
                    </td>

                    <td>
                        <button class="btn btn-secondary edit-student"
                            data-id="${student.student_id}" type="button">
                            Edit
                        </button>

                        <button class="btn btn-danger delete-student"
                            data-id="${student.student_id}" type="button">
                            Delete
                        </button>
                    </td>
                </tr>
            `;
        }).join('');

        if (filtered.length === 0) {
            tableBody.innerHTML = `
                <tr><td colspan="7">No student records found.</td></tr>
            `;
        }

        count.textContent = `${filtered.length} of ${students.length} student(s)`;
    }

    async function loadStudents() {
        try {
            count.textContent = 'Loading students...';
            const data = await request();
            students = data.students || [];
            renderStudents();
        } catch (error) {
            console.error(error);
            count.textContent = 'Unable to load records';
            alert(error.message);
        }
    }

    function closeModal() {
        document.getElementById('studentModal')?.remove();
        editingId = null;
    }

    function openModal(student = null) {
        editingId = student ? student.student_id : null;

        document.getElementById('studentModal')?.remove();

        const modal = document.createElement('div');
        modal.id = 'studentModal';
        modal.className = 'student-modal';

        modal.innerHTML = `
            <div class="student-modal-card">
                <div class="student-modal-heading">
                    <h2>${student ? 'Update Student' : 'Add Student'}</h2>
                    <button type="button" id="closeStudentModal"
                        class="modal-close">&times;</button>
                </div>

                <form id="studentForm">
                    <div class="student-form-grid">
                        <label>Student Number *
                            <input name="student_number" required maxlength="50"
                                value="${escapeHTML(student?.student_number)}">
                        </label>

                        <label>First Name *
                            <input name="first_name" required maxlength="100"
                                value="${escapeHTML(student?.first_name)}">
                        </label>

                        <label>Middle Name
                            <input name="middle_name" maxlength="100"
                                value="${escapeHTML(student?.middle_name)}">
                        </label>

                        <label>Last Name *
                            <input name="last_name" required maxlength="100"
                                value="${escapeHTML(student?.last_name)}">
                        </label>

                        <label>Program / Course
                            <input name="course" maxlength="100"
                                placeholder="e.g. BSIT"
                                value="${escapeHTML(student?.course)}">
                        </label>

                        <label>Year Level
                            <input name="year_level" maxlength="30"
                                placeholder="e.g. 2nd Year"
                                value="${escapeHTML(student?.year_level)}">
                        </label>

                        <label>Section
                            <input name="section" maxlength="50"
                                value="${escapeHTML(student?.section)}">
                        </label>

                        <label>Contact Number
                            <input name="contact_number" maxlength="30"
                                value="${escapeHTML(student?.contact_number)}">
                        </label>

                        <label class="student-full-width">Email
                            <input name="email" type="email" maxlength="150"
                                value="${escapeHTML(student?.email)}">
                        </label>
                    </div>

                    <div class="student-modal-actions">
                        <button type="button" id="cancelStudent"
                            class="btn btn-secondary">Cancel</button>

                        <button type="submit" class="btn btn-primary">
                            ${student ? 'Save Changes' : 'Add Student'}
                        </button>
                    </div>
                </form>
            </div>
        `;

        document.body.appendChild(modal);

        document.getElementById('closeStudentModal')
            .addEventListener('click', closeModal);

        document.getElementById('cancelStudent')
            .addEventListener('click', closeModal);

        modal.addEventListener('click', event => {
            if (event.target === modal) closeModal();
        });

        document.getElementById('studentForm')
            .addEventListener('submit', saveStudent);
    }

    async function saveStudent(event) {
        event.preventDefault();

        const form = event.target;
        const submitButton = form.querySelector('[type="submit"]');
        const formData = new FormData(form);
        const student = Object.fromEntries(formData.entries());

        const wasEditing = Boolean(editingId);

        submitButton.disabled = true;
        submitButton.textContent = 'Saving...';

        try {
            const url = editingId ? `${API}/${editingId}` : API;
            const method = editingId ? 'PUT' : 'POST';

            const data = await request(url, {
                method,
                body: JSON.stringify(student)
            });

            alert(data.message);
            closeModal();
            await loadStudents();
        } catch (error) {
            alert(error.message);
            submitButton.disabled = false;
            submitButton.textContent = wasEditing ? 'Save Changes' : 'Add Student';
        }
    }

    tableBody.addEventListener('click', async event => {
        const editButton = event.target.closest('.edit-student');
        const deleteButton = event.target.closest('.delete-student');

        if (editButton) {
            const student = students.find(item =>
                item.student_id === Number(editButton.dataset.id)
            );

            if (student) openModal(student);
        }

        if (deleteButton) {
            const id = Number(deleteButton.dataset.id);
            const student = students.find(item => item.student_id === id);

            if (!student) return;

            if (!confirm(`Delete ${student.first_name} ${student.last_name}?`)) {
                return;
            }

            try {
                const data = await request(`${API}/${id}`, {
                    method: 'DELETE'
                });

                alert(data.message);
                await loadStudents();
            } catch (error) {
                alert(error.message);
            }
        }
    });

    addButton.addEventListener('click', () => openModal());
    search.addEventListener('input', renderStudents);

    loadStudents();
});
