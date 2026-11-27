const API = 'http://127.0.0.1:8000';

let books = [];
let loans = [];
let overdue = [];
let filteredBooks = null;

const $ = id => document.getElementById(id);

async function apiFetch(path, options = {}) {
    const res = await fetch(API + path, {
        headers: {
            'Content-Type': 'application/json',
            ...(options.headers || {})
        },
        ...options
    });

    let data;
    try {
        data = await res.json();
    } catch {
        data = null;
    }

    if (!res.ok) {
    let message = `Request failed (${res.status})`;

    if (data?.detail) {
        if (Array.isArray(data.detail)) {
            message = data.detail
                .map(item => item.msg || JSON.stringify(item))
                .join(', ');
        } else if (typeof data.detail === 'object') {
            message = JSON.stringify(data.detail);
        } else {
            message = data.detail;
        }
    } else if (data?.error) {
        message = typeof data.error === 'object'
            ? JSON.stringify(data.error)
            : data.error;
    }

    throw new Error(message);
}
    return data;
}

function toast(message, error = false) {
    const el = $('toast');
    el.textContent = message;
    el.className = 'toast show' + (error ? ' error' : '');

    setTimeout(() => {
        el.className = 'toast';
    }, 2600);
}

function esc(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    }[char]));
}

function emptyRow(columns, message = 'No records found.') {
    return `<tr><td class="empty" colspan="${columns}">${esc(message)}</td></tr>`;
}

/* NAVIGATION */

function showSection(name) {
    document.querySelectorAll('.section').forEach(section => {
        section.classList.remove('active');
    });

    $(name + '-section')?.classList.add('active');

    document.querySelectorAll('.nav-item').forEach(button => {
        button.classList.toggle('active', button.dataset.section === name);
    });

    const titles = {
        dashboard: ['Dashboard', 'Your library overview at a glance.'],
        books: ['Books', 'Manage your library collection.'],
        loans: ['Loans', 'Manage borrowing and returns.'],
        overdue: ['Overdue', 'Review overdue borrowing records.']
    };

    $('page-title').textContent = titles[name][0];
    $('page-subtitle').textContent = titles[name][1];

    // Add Book button only on Dashboard and Books
    $('open-add-book').style.display =
        (name === 'dashboard' || name === 'books')
        ? 'inline-flex'
        : 'none';
}

/* MODALS */

function openModal(id) {
    $(id)?.classList.add('open');
}

function closeModal(id) {
    $(id)?.classList.remove('open');
}

/* BOOK HELPERS */

function bookId(book) {
    return book.book_id ?? book.id;
}

function bookTitle(book) {
    return book.title ?? book.book_title ?? 'Untitled';
}

function totalCopies(book) {
    return Number(book.total_copies ?? book.copies ?? book.quantity ?? 0);
}

function loanId(loan) {
    return loan.loan_id ?? loan.id;
}

function returned(loan) {
    return loan.returned === true ||
           loan.is_returned === true ||
           loan.status === 'returned';
}

function activeLoansFor(id) {
    return loans.filter(loan =>
        String(loan.book_id ?? '') === String(id) &&
        !returned(loan)
    ).length;
}

/* AVAILABILITY */

function availableCopies(book) {
    const total = totalCopies(book);
    const borrowed = activeLoansFor(bookId(book));

    return Math.max(0, total - borrowed);
}

/* BOOK SORT */

function sortBooks(array) {
    const direction = $('bookSort')?.value || 'asc';

    return [...array].sort((a, b) =>
        String(bookId(a)).localeCompare(
            String(bookId(b)),
            undefined,
            { numeric: true }
        ) * (direction === 'desc' ? -1 : 1)
    );
}

/* BOOK DISPLAY */

function renderBooks() {
    const source = filteredBooks !== null ? filteredBooks : books;
    const sorted = sortBooks(source);

    $('books-table').innerHTML = sorted.length
        ? sorted.map(book => `
            <tr>
                <td>${esc(bookId(book))}</td>
                <td><strong>${esc(bookTitle(book))}</strong></td>
                <td>${esc(totalCopies(book))}</td>
                <td>
                    <span class="pill">
                        ${esc(availableCopies(book))} available
                    </span>
                </td>
                <td>
                    <div class="actions">
                        <button class="action-btn"
                            data-borrow="${esc(bookId(book))}">
                            Borrow
                        </button>

                        <button class="action-btn btn-danger"
                            data-deletebook="${esc(bookId(book))}">
                            Delete
                        </button>
                    </div>
                </td>
            </tr>
        `).join('')
        : emptyRow(5, 'No matching books found.');

    renderDashboardBooks();
}

function renderDashboardBooks() {
    const subset = sortBooks(books).slice(0, 6);

    $('dashboard-books-table').innerHTML = subset.length
        ? subset.map(book => `
            <tr>
                <td>${esc(bookId(book))}</td>
                <td>${esc(bookTitle(book))}</td>
                <td>${esc(totalCopies(book))}</td>
                <td>
                    <span class="pill">
                        ${esc(availableCopies(book))} available
                    </span>
                </td>
            </tr>
        `).join('')
        : emptyRow(4);

    $('total-books').textContent = books.length;

    $('available-books').textContent =
        books.reduce((sum, book) =>
            sum + availableCopies(book), 0);
}

/* LOANS */

function loanBook(loan) {
    return loan.book_title ?? loan.title ?? loan.book_id ?? '—';
}

function borrower(loan) {
    return loan.borrower_name ?? loan.borrower ?? '—';
}

function borrowedDay(loan) {
    return loan.borrowed_day ??
           loan.checkout_day ??
           loan.borrow_day ??
           '—';
}

function dueDay(loan) {
    return loan.due_day ??
           loan.return_due_day ??
           loan.due_date ??
           '—';
}

function renderLoans() {
    const query = ($('loan-search')?.value || '').toLowerCase();

    const filtered = loans.filter(loan =>
        !query ||
        [
            loanId(loan),
            loanBook(loan),
            borrower(loan),
            borrowedDay(loan),
            dueDay(loan)
        ].some(value => String(value).toLowerCase().includes(query))
    );

    $('loans-table').innerHTML = filtered.length
        ? filtered.map(loan => `
            <tr>
                <td>${esc(loanId(loan))}</td>
                <td>${esc(loanBook(loan))}</td>
                <td>${esc(borrower(loan))}</td>
                <td>${esc(borrowedDay(loan))}</td>
                <td>${esc(dueDay(loan))}</td>
                <td>
                    <span class="pill ${returned(loan) ? '' : 'warn'}">
                        ${returned(loan) ? 'Returned' : 'Active'}
                    </span>
                </td>
                <td>
                    <div class="actions">
                        ${returned(loan) ? '' : `
                            <button class="action-btn btn-success"
                                data-return="${esc(loanId(loan))}">
                                Return
                            </button>
                        `}
                        <button class="action-btn btn-danger"
                            data-deleteloan="${esc(loanId(loan))}">
                            Delete
                        </button>
                    </div>
                </td>
            </tr>
        `).join('')
        : emptyRow(7);

    $('active-loans').textContent =
        loans.filter(loan => !returned(loan)).length;
}

/* OVERDUE */

function renderOverdue() {
    $('overdue-table').innerHTML = overdue.length
        ? overdue.map(loan => `
            <tr>
                <td>${esc(loanId(loan))}</td>
                <td>${esc(loanBook(loan))}</td>
                <td>${esc(borrower(loan))}</td>
                <td>${esc(dueDay(loan))}</td>
                <td>
                    <span class="pill red">
                        ${esc(loan.days_overdue ?? loan.overdue_days ?? 'Overdue')}
                    </span>
                </td>
            </tr>
        `).join('')
        : emptyRow(5, 'No overdue loans found.');

    $('overdue-count').textContent = overdue.length;
}

/* LOAD DATA */

async function loadBooks() {
    books = await apiFetch('/books');

    if (!Array.isArray(books)) {
        books = books.books || [];
    }
}

async function loadLoans() {
    loans = await apiFetch('/loans');

    if (!Array.isArray(loans)) {
        loans = loans.loans || [];
    }
}

async function loadOverdue() {
    const day = $('current-day').value || 100;

    overdue = await apiFetch(
        `/overdue?current_day=${encodeURIComponent(day)}`
    );

    if (!Array.isArray(overdue)) {
        overdue = overdue.loans || overdue.overdue || [];
    }
}

async function refreshAll() {
    try {
        await Promise.all([
            loadBooks(),
            loadLoans(),
            loadOverdue()
        ]);

        // Render only after books and loans are both loaded
        renderBooks();
        renderLoans();
        renderOverdue();

        $('api-status').textContent = 'Connected';
        $('api-status').style.color = 'var(--green)';

    } catch (error) {
        $('api-status').textContent = 'Unavailable';
        $('api-status').style.color = 'var(--red)';
        toast(error.message, true);
    }
}

/* ADD BOOK */

async function addBook(event) {
    event.preventDefault();

    const payload = {
        book_id: $('new-book-id').value.trim(),
        title: $('new-book-title').value.trim(),
        total_copies: Number($('new-book-copies').value)
    };

    try {
        await apiFetch('/books', {
            method: 'POST',
            body: JSON.stringify(payload)
        });

        closeModal('add-book-modal');
        event.target.reset();
        $('new-book-copies').value = 1;

        toast('Book added successfully');
        await refreshAll();

    } catch (error) {
        toast(error.message, true);
    }
}

/* DELETE BOOK */

async function deleteBook(id) {
    if (!confirm(`Delete book ${id}?`)) return;

    try {
        await apiFetch(`/books/${encodeURIComponent(id)}`, {
            method: 'DELETE'
        });

        toast('Book deleted');
        await refreshAll();

    } catch (error) {
        toast(error.message, true);
    }
}

/* BORROW */

async function borrowBook(event) {
    event.preventDefault();

    const payload = {
        book_id: $('borrow-book-id').value.trim(),
        borrower_name: $('borrower-name').value.trim(),
        checkout_day: Number($('checkout-day').value)
    };

    try {
        await apiFetch('/borrow', {
            method: 'POST',
            body: JSON.stringify(payload)
        });

        closeModal('borrow-modal');
        event.target.reset();
        $('checkout-day').value = 100;

        toast('Loan created');
        await refreshAll();

    } catch (error) {
        toast(error.message, true);
    }
}

/* RETURN */

async function returnLoan(id) {
    try {
        await apiFetch(`/return/${encodeURIComponent(id)}`, {
            method: 'POST'
        });

        toast('Book returned');
        await refreshAll();

    } catch (error) {
        toast(error.message, true);
    }
}

/* DELETE LOAN */

async function deleteLoan(id) {
    if (!confirm(`Delete loan ${id}?`)) return;

    try {
        await apiFetch(`/loans/${encodeURIComponent(id)}`, {
            method: 'DELETE'
        });

        toast('Loan deleted');
        await refreshAll();

    } catch (error) {
        toast(error.message, true);
    }
}

/* SEARCH */

async function searchBooks() {
    const query = $('book-search').value.trim().toLowerCase();

    if (!query) {
        filteredBooks = null;
    } else {
        filteredBooks = books.filter(book =>
            String(bookId(book)).toLowerCase().includes(query) ||
            String(bookTitle(book)).toLowerCase().includes(query)
        );
    }

    renderBooks();
}

/* NUMBER STEPPERS */

function initNumberSteppers() {
    document.querySelectorAll('input[type="number"]').forEach(input => {
        if (input.closest('.number-stepper')) return;

        const wrapper = document.createElement('div');
        wrapper.className = 'number-stepper';

        input.parentNode.insertBefore(wrapper, input);
        wrapper.appendChild(input);

        const controls = document.createElement('div');
        controls.className = 'stepper-controls';

        controls.innerHTML = `
            <button type="button" class="stepper-btn" aria-label="Increase">+</button>
            <button type="button" class="stepper-btn" aria-label="Decrease">−</button>
        `;

        wrapper.appendChild(controls);

        const [increase, decrease] =
            controls.querySelectorAll('button');

        function change(delta) {
            const min = input.min === '' ? -Infinity : Number(input.min);
            const max = input.max === '' ? Infinity : Number(input.max);
            const step = input.step === 'any' ? 1 : Number(input.step || 1);

            let value = Number(input.value || 0) + delta * step;

            value = Math.max(min, Math.min(max, value));

            input.value = value;

            input.dispatchEvent(new Event('input', { bubbles: true }));
            input.dispatchEvent(new Event('change', { bubbles: true }));
        }

        increase.addEventListener('click', () => change(1));
        decrease.addEventListener('click', () => change(-1));
    });
}

/* EVENTS */

document.querySelectorAll('.nav-item').forEach(button => {
    button.addEventListener('click', () =>
        showSection(button.dataset.section)
    );
});

document.querySelectorAll('[data-goto]').forEach(button => {
    button.addEventListener('click', () =>
        showSection(button.dataset.goto)
    );
});

$('open-add-book').addEventListener('click', () =>
    openModal('add-book-modal')
);

document.querySelectorAll('[data-close]').forEach(button => {
    button.addEventListener('click', () =>
        closeModal(button.dataset.close)
    );
});

document.querySelectorAll('.modal-backdrop').forEach(modal => {
    modal.addEventListener('click', event => {
        if (event.target === modal) {
            closeModal(modal.id);
        }
    });
});

$('add-book-form').addEventListener('submit', addBook);
$('borrow-form').addEventListener('submit', borrowBook);
$('bookSort').addEventListener('change', renderBooks);
$('book-search').addEventListener('input', searchBooks);
$('loan-search').addEventListener('input', renderLoans);

$('refresh-overdue').addEventListener('click', () =>
    loadOverdue().then(renderOverdue).catch(error => toast(error.message, true))
);

document.addEventListener('click', event => {
    const borrowButton = event.target.closest('[data-borrow]');
    if (borrowButton) {
        $('borrow-book-id').value = borrowButton.dataset.borrow;
        openModal('borrow-modal');
    }

    const deleteBookButton = event.target.closest('[data-deletebook]');
    if (deleteBookButton) {
        deleteBook(deleteBookButton.dataset.deletebook);
    }

    const returnButton = event.target.closest('[data-return]');
    if (returnButton) {
        returnLoan(returnButton.dataset.return);
    }

    const deleteLoanButton = event.target.closest('[data-deleteloan]');
    if (deleteLoanButton) {
        deleteLoan(deleteLoanButton.dataset.deleteloan);
    }
});

/* START */

initNumberSteppers();
showSection('dashboard');
refreshAll();
/* =====================================
   LIBRA SETTINGS ENGINE
===================================== */

// Settings button
$('settings-btn').addEventListener('click', () => {
    openModal('settings-modal');
});

const LIBRA_SETTINGS_KEY = 'libra_settings';

const defaultSettings = {
    theme: 'light',
    accent: 'terracotta',
    font: 'normal',
    animations: true
};

function getSettings() {
    try {
        return {
            ...defaultSettings,
            ...JSON.parse(localStorage.getItem(LIBRA_SETTINGS_KEY) || '{}')
        };
    } catch {
        return { ...defaultSettings };
    }
}

function saveSettings(settings) {
    localStorage.setItem(
        LIBRA_SETTINGS_KEY,
        JSON.stringify(settings)
    );
}

function applySettings(settings) {

    // Theme
    document.body.classList.toggle(
        'dark-theme',
        settings.theme === 'dark'
    );

    // Accent colour
    document.body.classList.remove(
        'accent-blue',
        'accent-green',
        'accent-violet'
    );

    if (settings.accent !== 'terracotta') {
        document.body.classList.add(
            'accent-' + settings.accent
        );
    }

    // Font size
    document.body.classList.toggle(
        'large-font',
        settings.font === 'large'
    );

    // Animations
    document.body.classList.toggle(
        'no-animations',
        !settings.animations
    );

    // Update settings controls
    $('theme-setting').value = settings.theme;
    $('accent-setting').value = settings.accent;
    $('font-setting').value = settings.font;
    $('animation-setting').checked = settings.animations;
}

function updateSetting(key, value) {
    const settings = getSettings();

    settings[key] = value;

    saveSettings(settings);
    applySettings(settings);
}

// Theme
$('theme-setting').addEventListener('change', event => {
    updateSetting('theme', event.target.value);
});

// Accent colour
$('accent-setting').addEventListener('change', event => {
    updateSetting('accent', event.target.value);
});

// Font size
$('font-setting').addEventListener('change', event => {
    updateSetting('font', event.target.value);
});

// Animations
$('animation-setting').addEventListener('change', event => {
    updateSetting('animations', event.target.checked);
});

// Refresh library data
$('settings-refresh').addEventListener('click', async () => {
    const button = $('settings-refresh');

    button.disabled = true;
    button.textContent = 'Refreshing...';

    try {
        await refreshAll();
        toast('Library data refreshed');
    } catch (error) {
        toast(error.message, true);
    } finally {
        button.disabled = false;
        button.textContent = 'Refresh';
    }
});

// Reset preferences
$('reset-settings').addEventListener('click', () => {

    if (!confirm('Reset all appearance preferences to default?')) {
        return;
    }

    saveSettings(defaultSettings);
    applySettings(defaultSettings);

    toast('Settings restored');
});

// Initialize settings
applySettings(getSettings());
