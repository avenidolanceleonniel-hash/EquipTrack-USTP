(() => {
    "use strict";

    document.addEventListener("DOMContentLoaded", loadStudentDashboard);

    async function loadStudentDashboard() {
        const token = sessionStorage.getItem("equiptrack_token");

        if (!token) {
            showDashboardError("Please log in again to view your dashboard.");
            return;
        }

        try {
            const response = await fetch(
                `${window.EQUIPTRACK_API_BASE}/student/borrowing`,
                {
                    method: "GET",
                    headers: {
                        Authorization: `Bearer ${token}`
                    }
                }
            );

            const data = await response.json();

            if (!response.ok || !data.success) {
                throw new Error(
                    data.message || "Failed to load your borrowing records."
                );
            }

            const requests = Array.isArray(data.requests)
                ? data.requests
                : [];

            updateStudentStatistics(requests);
            updateStudentRecentActivities(requests);

        } catch (error) {
            console.error("Student dashboard loading error:", error);
            showDashboardError(
                error.message || "Unable to load your dashboard."
            );
        }
    }

    function getOutstandingQuantity(request) {
        return (request.items || []).reduce((sum, item) => {
            return sum + Math.max(
                0,
                Number(item.quantity_released || 0) -
                Number(item.quantity_returned || 0)
            );
        }, 0);
    }

    function updateStudentStatistics(requests) {
        const pending = requests.filter(
            request => request.request_status === "Pending"
        ).length;

        const approved = requests.filter(
            request => request.request_status === "Approved"
        ).length;

        const currentlyBorrowed = requests.filter(request => {
            const activeStatus = [
                "Released",
                "Partially Returned"
            ].includes(request.request_status);

            return activeStatus && getOutstandingQuantity(request) > 0;
        });

        const dueSoon = currentlyBorrowed.filter(request => {
            const daysRemaining = getCalendarDaysUntil(request.due_date);

            return daysRemaining !== null &&
                daysRemaining >= 0 &&
                daysRemaining <= 2;
        }).length;

        const overdue = currentlyBorrowed.filter(request => {
            const daysRemaining = getCalendarDaysUntil(request.due_date);

            return daysRemaining !== null && daysRemaining < 0;
        }).length;

        setText("studentTotalRequests", requests.length);
        setText("studentPendingRequests", pending);
        setText("studentApprovedRequests", approved);
        setText("studentCurrentlyBorrowed", currentlyBorrowed.length);
        setText("studentDueSoon", dueSoon);
        setText("studentOverdue", overdue);
    }

    function updateStudentRecentActivities(requests) {
        const tbody = document.getElementById(
            "studentRecentActivitiesBody"
        );

        if (!tbody) return;

        if (requests.length === 0) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="4" class="muted">
                        You haven't submitted any borrowing requests yet.
                    </td>
                </tr>
            `;
            return;
        }

        const recentRequests = [...requests]
            .sort((a, b) => {
                const dateA = new Date(a.created_at || a.requested_date).getTime();
                const dateB = new Date(b.created_at || b.requested_date).getTime();

                return dateB - dateA;
            })
            .slice(0, 5);

        tbody.innerHTML = recentRequests.map(request => {
            const requestNumber = `REQ-${String(
                request.request_id
            ).padStart(3, "0")}`;

            const equipmentNames = (request.items || [])
                .map(item => item.equipment_name)
                .filter(Boolean);

            const equipmentText = equipmentNames.length
                ? [...new Set(equipmentNames)].join(", ")
                : "No equipment details";

            const status = request.request_status || "Unknown";

            return `
                <tr>
                    <td>${escapeHTML(requestNumber)}</td>
                    <td>${escapeHTML(equipmentText)}</td>
                    <td>${escapeHTML(formatStudentDate(request.requested_date))}</td>
                    <td>
                        <span class="status ${getStudentStatusClass(status)}">
                            ${escapeHTML(status)}
                        </span>
                    </td>
                </tr>
            `;
        }).join("");
    }

    function getLocalCalendarDate(value) {
        if (!value) return null;

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) return null;

        return Date.UTC(
            date.getFullYear(),
            date.getMonth(),
            date.getDate()
        );
    }

    function getCalendarDaysUntil(dateValue) {
        const dueDate = getLocalCalendarDate(dateValue);

        if (dueDate === null) return null;

        const now = new Date();

        const today = Date.UTC(
            now.getFullYear(),
            now.getMonth(),
            now.getDate()
        );

        return Math.round((dueDate - today) / 86400000);
    }

    function formatStudentDate(value) {
        if (!value) return "--";

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) return "--";

        return date.toLocaleDateString("en-PH", {
            month: "short",
            day: "numeric",
            year: "numeric"
        });
    }

    function getStudentStatusClass(status) {
        const classes = {
            Pending: "pending",
            Approved: "approved",
            Rejected: "rejected",
            Released: "processing",
            "Partially Returned": "processing",
            Returned: "returned"
        };

        return classes[status] || "processing";
    }

    function setText(id, value) {
        const element = document.getElementById(id);

        if (element) {
            element.textContent = value;
        }
    }

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, character => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[character]);
    }

    function showDashboardError(message) {
        [
            "studentTotalRequests",
            "studentPendingRequests",
            "studentApprovedRequests",
            "studentCurrentlyBorrowed",
            "studentDueSoon",
            "studentOverdue"
        ].forEach(id => setText(id, "--"));

        const tbody = document.getElementById(
            "studentRecentActivitiesBody"
        );

        if (tbody) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="4" class="muted">
                        ${escapeHTML(message)}
                    </td>
                </tr>
            `;
        }
    }
})();