# EquipTrack – Frontend Starter

This project follows the requested folder structure and uses HTML, CSS, and JavaScript.

## Important
- This is a frontend starter with demonstration data and browser-side interactions.
- It does not yet provide real authentication, multi-user access, or MySQL persistence.
- Do not use real passwords or sensitive student information in this frontend-only version.
- The `backend/` folder is intentionally not included yet; it will be added when Express.js and MySQL are implemented.
- The USTP logo is represented by a placeholder in the interface. Replace it with an official logo file only if you have permission to use the official asset.

## Run
Open `index.html` in a browser, or enable GitHub Pages for the repository.
For best local testing, use VS Code Live Server.

## New-chat continuation prompt
Copy this prompt into a new ChatGPT conversation if the current chat reaches its limit:

> Continue helping me build my school project, EquipTrack: Student Equipment Borrowing and Return Management System. I am using GitHub and HTML, CSS, and JavaScript first; Express.js and MySQL will be added later. Follow this exact project structure:
>
> - `index.html`, `login.html`
> - `admin/dashboard.html`, `staff/dashboard.html`, `student/dashboard.html`
> - `pages/students.html`, `staff.html`, `categories.html`, `equipment.html`, `borrowing-requests.html`, `approved-requests.html`, `release-return.html`, `time-logs.html`, `payments.html`, `maintenance.html`, `notifications.html`, `reports.html`, `settings.html`
> - CSS: `style.css`, `login.css`, `dashboard.css`, `students.css`, `staff.css`, `equipment.css`, `borrowing.css`, `payments.css`, `maintenance.css`, `reports.css`, `responsive.css`
> - JS: `app.js`, `auth.js`, `dashboard.js`, `students.js`, `staff.js`, `categories.js`, `equipment.js`, `borrowing.js`, `release-return.js`, `time-logs.js`, `payments.js`, `maintenance.js`, `notifications.js`, `reports.js`
> - `assets/images/`, `assets/icons/`
>
> Design: dark charcoal background, green accents, USTP/EquipTrack branding, clean tables and forms, icons rather than photos for each equipment item, and responsive desktop/tablet/mobile layouts. Admin and Staff features first; Student portal afterward. The project should support student/staff/category/equipment management, borrowing requests and approval, release and return, requested/released/returned timestamps, payment records, maintenance, notifications, reports, and settings.
>
> Please inspect the attached EquipTrack source ZIP and continue from the existing code rather than starting over. Explain steps clearly and give complete replacement code with exact file paths. Keep frontend demo data clearly marked until the backend is connected.
>
> Current status: frontend starter files are generated; backend and MySQL are not implemented. Ask me what I have tested or which feature I want to improve next.
