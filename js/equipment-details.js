document.addEventListener('DOMContentLoaded', async () => {
    const content = document.getElementById('detailsContent');
    const backLink = document.getElementById('backLink');

    const user = window.EquipTrackAuth?.getUser();
    const role = user?.role;

    const equipmentId = Number(
        new URLSearchParams(window.location.search).get('id')
    );

    const isStudent = role === 'Student';

    const API_URL = isStudent
        ? `${window.EQUIPTRACK_API_BASE}/student/equipment/${equipmentId}`
        : `${window.EQUIPTRACK_API_BASE}/equipment/${equipmentId}`;

    backLink.href = isStudent
        ? 'student/equipment.html'
        : 'pages/equipment.html';

    function escapeHTML(value) {
        return String(value ?? '').replace(/[&<>"']/g, character => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#39;'
        })[character]);
    }

    function showMessage(message) {
        content.innerHTML = `
            <section class="panel details-message">
                ${escapeHTML(message)}
            </section>
        `;
    }

    if (!Number.isInteger(equipmentId) || equipmentId <= 0) {
        showMessage('Invalid equipment ID.');
        return;
    }

    if (!['Admin', 'Staff', 'Student'].includes(role)) {
        showMessage('Unable to identify your account role. Please log in again.');
        return;
    }

    try {
        const token = window.EquipTrackAuth.getToken();

        const response = await fetch(API_URL, {
            headers: {
                Authorization: `Bearer ${token}`
            }
        });

        const data = await response.json();

        if (!response.ok || !data.success || !data.equipment) {
            throw new Error(data.message || 'Unable to load equipment details.');
        }

        const item = data.equipment;

        const imageBase = window.EQUIPTRACK_API_BASE.replace(/\/api\/?$/, '');

        const imageUrl = item.image_url
            ? (String(item.image_url).startsWith('http')
                ? item.image_url
                : imageBase + item.image_url)
            : '';

        const imageHTML = imageUrl
            ? `
                <img
                    src="${escapeHTML(imageUrl)}"
                    alt="${escapeHTML(item.equipment_name)}"
                    onerror="this.style.display='none'; this.nextElementSibling.style.display='grid';">
                <div class="details-image-placeholder" style="display:none;">
                    <i class="fa-solid fa-box-open"></i>
                    <span>Image unavailable</span>
                </div>
            `
            : `
                <div class="details-image-placeholder">
                    <i class="fa-solid fa-box-open"></i>
                    <span>No equipment image uploaded</span>
                </div>
            `;

        const available = Number(item.available_quantity || 0);
        const total = Number(item.total_quantity || 0);
        const rate = Number(item.rental_rate || 0);

        const status = String(item.equipment_status || 'Unknown');
        const unavailable = available <= 0 ||
            status.toLowerCase() !== 'available';

        const actions = isStudent
            ? `
                <div class="details-actions">
                    <a
                        class="btn btn-primary"
                        href="student/equipment.html?request=${equipmentId}"
                        ${unavailable ? 'aria-disabled="true" style="pointer-events:none;opacity:.5;"' : ''}>
                        <i class="fa-solid fa-hand-holding"></i>
                        Request Equipment
                    </a>
                </div>
            `
            : `
                <div class="details-actions">
                    <a class="btn btn-primary" href="pages/equipment.html?edit=${equipmentId}">
                        <i class="fa-solid fa-pen"></i>
                        Edit Equipment
                    </a>
                </div>
            `;

        content.innerHTML = `
            <div class="details-layout">
                <section class="panel details-image-panel">
                    ${imageHTML}
                </section>

                <section class="panel details-info">
                    <span class="details-category">
                        ${escapeHTML(item.category_name || 'Uncategorized')}
                    </span>

                    <h2 class="details-name">
                        ${escapeHTML(item.equipment_name)}
                    </h2>

                    <p>
                        <span class="details-status ${unavailable ? 'unavailable' : ''}">
                            ${escapeHTML(status)}
                        </span>
                    </p>

                    <p class="details-description">
                        ${escapeHTML(item.description || 'No description provided.')}
                    </p>

                    <div class="details-stats">
                        <div class="details-stat">
                            <span>Equipment ID</span>
                            <strong>EQ-${String(item.equipment_id).padStart(3, '0')}</strong>
                        </div>

                        <div class="details-stat">
                            <span>Total Quantity</span>
                            <strong>${total}</strong>
                        </div>

                        <div class="details-stat">
                            <span>Available Quantity</span>
                            <strong>${available}</strong>
                        </div>

                        <div class="details-stat">
                            <span>Rental Rate / Day</span>
                            <strong>₱${rate.toFixed(2)}</strong>
                        </div>
                    </div>

                    ${actions}
                </section>
            </div>
        `;
    } catch (error) {
        console.error('Equipment details error:', error);
        showMessage(error.message || 'Failed to load equipment details.');
    }
});