document.addEventListener('DOMContentLoaded', () => {

    // Mobile sidebar
    const toggle = document.getElementById('menuToggle');
    const sidebar = document.getElementById('sidebar');

    if (toggle && sidebar) {
        toggle.addEventListener('click', () => {
            sidebar.classList.toggle('sidebar-open');
        });
    }

    // Generic table search for pages without dedicated search
    const search = document.getElementById('tableSearch');
    const table = document.getElementById('dataTable');

    if (search && table && !search.hasAttribute('data-module-search')) {
        search.addEventListener('input', () => {
            const term = search.value.toLowerCase();
            let shown = 0;

            table.querySelectorAll('tbody tr').forEach(row => {
                const match = row.textContent.toLowerCase().includes(term);
                row.hidden = !match;
                if (match) shown++;
            });

            const count = document.getElementById('recordCount');
            if (count) count.textContent = `${shown} record(s) shown`;
        });
    }

    // Generic placeholder only for pages without dedicated module handler
    const action = document.getElementById('primaryAction');

    if (action && !action.hasAttribute('data-module-action')) {
        action.addEventListener('click', () => {
            alert(
                'This action will be connected to the form and database in the next development stage.'
            );
        });
    }

});
