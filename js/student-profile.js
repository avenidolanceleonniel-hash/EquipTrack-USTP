(() => {
    "use strict";

    document.addEventListener("DOMContentLoaded", loadStudentProfile);

    async function loadStudentProfile() {
        const token = sessionStorage.getItem("equiptrack_token");

        if (!token) {
            showProfileError("Please log in again to view your profile.");
            return;
        }

        try {
            const response = await fetch(
                `${window.EQUIPTRACK_API_BASE}/student/profile`,
                {
                    method: "GET",
                    headers: {
                        Authorization: `Bearer ${token}`
                    }
                }
            );

            const data = await response.json();

            if (!response.ok || !data.success || !data.profile) {
                throw new Error(
                    data.message || "Failed to load your student profile."
                );
            }

            displayProfile(data.profile);

        } catch (error) {
            console.error("Student profile loading error:", error);
            showProfileError(
                error.message || "Unable to load your student profile."
            );
        }
    }

    function displayProfile(profile) {
        const firstName = profile.first_name || "";
        const middleName = profile.middle_name || "";
        const lastName = profile.last_name || "";

        const fullName = [firstName, middleName, lastName]
            .filter(value => String(value).trim())
            .join(" ") || "Student";

        setText("profileFullName", fullName);
        setText("currentUserName", fullName);
        setText("profileStudentNumber", `Student Number: ${profile.student_number || "--"}`);

        setText("profileFirstName", firstName);
        setText("profileMiddleName", middleName);
        setText("profileLastName", lastName);
        setText("profileEmail", profile.email);
        setText("profileContact", profile.contact_number);

        setText("profileStudentNumberDetails", profile.student_number);
        setText("profileCourse", profile.course);
        setText("profileYearLevel", profile.year_level);
        setText("profileSection", profile.section);

        setText(
            "profileCreatedAt",
            formatProfileDate(profile.created_at)
        );

        setText("profileMessage", "Your profile information has been loaded successfully.");
    }

    function setText(id, value) {
        const element = document.getElementById(id);

        if (!element) return;

        const normalized = value === null || value === undefined ||
            String(value).trim() === ""
            ? "--"
            : String(value);

        element.textContent = normalized;
    }

    function formatProfileDate(value) {
        if (!value) return "--";

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) return "--";

        return date.toLocaleDateString("en-PH", {
            month: "long",
            day: "numeric",
            year: "numeric"
        });
    }

    function showProfileError(message) {
        setText("profileMessage", message);
        setText("profileFullName", "Profile unavailable");
        setText("profileStudentNumber", "Student Number: --");
    }
})();
