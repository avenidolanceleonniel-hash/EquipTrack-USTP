document.addEventListener('DOMContentLoaded', () => {
    const API = `${window.EQUIPTRACK_API_BASE}/student/payments`;

    const invoiceList = document.getElementById('invoiceList');
    const paymentHistory = document.getElementById('paymentHistory');

    const totalInvoicedElement = document.getElementById('totalInvoiced');
    const totalPaidElement = document.getElementById('totalPaid');
    const totalBalanceElement = document.getElementById('totalBalance');

    const invoiceCount = document.getElementById('invoiceCount');
    const historyCount = document.getElementById('historyCount');

    let invoices = [];
    let history = [];

    function getToken() {
        return sessionStorage.getItem('equiptrack_token');
    }

    async function apiRequest(url) {
        const token = getToken();

        if (!token) {
            throw new Error('Login session not found. Please log in again.');
        }

        const response = await fetch(url, {
            headers: {
                Authorization: `Bearer ${token}`
            }
        });

        let result = {};

        try {
            result = await response.json();
        } catch (_) {
            result = {};
        }

        if (!response.ok) {
            throw new Error(
                result.message || `Request failed (${response.status}).`
            );
        }

        return result;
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

    function formatMoney(value) {
        return new Intl.NumberFormat('en-PH', {
            style: 'currency',
            currency: 'PHP'
        }).format(Number(value) || 0);
    }

    function formatDate(value) {
        if (!value) return 'Not available';

        const date = new Date(value);

        return Number.isNaN(date.getTime())
            ? 'Not available'
            : date.toLocaleDateString('en-PH', {
                year: 'numeric',
                month: 'short',
                day: 'numeric'
            });
    }

    function statusClass(status) {
        const value = String(status || '').toLowerCase();

        if (value === 'paid') return 'paid';
        if (value === 'partially paid') return 'partial';
        if (value === 'pending') return 'pending';

        return 'unpaid';
    }

    function updateSummary() {
        const invoiced = invoices.reduce(
            (sum, item) => sum + Number(item.invoice_amount || 0),
            0
        );

        const paid = invoices.reduce(
            (sum, item) => sum + Number(item.total_paid || 0),
            0
        );

        const balance = invoices.reduce(
            (sum, item) => sum + Number(item.remaining_balance || 0),
            0
        );

        totalInvoicedElement.textContent = formatMoney(invoiced);
        totalPaidElement.textContent = formatMoney(paid);
        totalBalanceElement.textContent = formatMoney(balance);
    }

    function renderInvoices() {
        invoiceCount.textContent =
            `${invoices.length} invoice(s)`;

        if (!invoices.length) {
            invoiceList.innerHTML = `
                <div class="payment-empty">
                    <i class="fa-solid fa-file-circle-check"></i>
                    <h3>No rental invoices yet</h3>
                    <p class="muted">
                        Your finalized rental invoices will appear here
                        after all equipment in a borrowing request has been returned.
                    </p>
                </div>
            `;
            return;
        }

        invoiceList.innerHTML = invoices.map(invoice => {
            const status = String(invoice.invoice_status || 'Unpaid');

            return `
                <article class="student-invoice">
                    <div class="invoice-top">
                        <div>
                            <h3>Invoice #${Number(invoice.invoice_id)}</h3>
                            <div class="invoice-meta">
                                Request #${Number(invoice.request_id)}
                                &nbsp;·&nbsp;
                                Due date: ${escapeHTML(formatDate(invoice.due_date))}
                            </div>
                        </div>

                        <span class="payment-status ${statusClass(status)}">
                            ${escapeHTML(status)}
                        </span>
                    </div>

                    <div class="invoice-amounts">
                        <div>
                            <span>Invoice Amount</span>
                            <strong>${formatMoney(invoice.invoice_amount)}</strong>
                        </div>

                        <div>
                            <span>Total Paid</span>
                            <strong>${formatMoney(invoice.total_paid)}</strong>
                        </div>

                        <div class="invoice-balance">
                            <span>Remaining Balance</span>
                            <strong>${formatMoney(invoice.remaining_balance)}</strong>
                        </div>
                    </div>
                </article>
            `;
        }).join('');
    }

    function renderHistory() {
        historyCount.textContent =
            `${history.length} payment record(s)`;

        if (!history.length) {
            paymentHistory.innerHTML = `
                <tr>
                    <td colspan="6" class="payment-empty">
                        No installment payments have been recorded yet.
                    </td>
                </tr>
            `;
            return;
        }

        paymentHistory.innerHTML = history.map(payment => {
            const status = String(payment.payment_status || 'Pending');

            return `
                <tr>
                    <td>PAY-${String(payment.payment_id).padStart(3, '0')}</td>
                    <td>REQ-${String(payment.request_id).padStart(3, '0')}</td>
                    <td>${formatMoney(payment.amount)}</td>
                    <td>${escapeHTML(payment.payment_method || 'Not specified')}</td>
                    <td>${escapeHTML(formatDate(payment.payment_date))}</td>
                    <td>
                        <span class="payment-status ${statusClass(status)}">
                            ${escapeHTML(status)}
                        </span>
                    </td>
                </tr>
            `;
        }).join('');
    }

    async function loadPayments() {
        try {
            const result = await apiRequest(API);

            invoices = Array.isArray(result.invoices)
                ? result.invoices
                : [];

            history = Array.isArray(result.history)
                ? result.history
                : [];

            updateSummary();
            renderInvoices();
            renderHistory();

        } catch (error) {
            invoiceList.innerHTML = `
                <div class="payment-empty">
                    <i class="fa-solid fa-circle-exclamation"></i>
                    <h3>Unable to load invoices</h3>
                    <p>${escapeHTML(error.message)}</p>
                </div>
            `;

            paymentHistory.innerHTML = `
                <tr>
                    <td colspan="6" class="payment-empty">
                        Unable to load payment history.
                    </td>
                </tr>
            `;

            invoiceCount.textContent = 'Unable to load invoices';
            historyCount.textContent = 'Unable to load records';
        }
    }

    loadPayments();
});
