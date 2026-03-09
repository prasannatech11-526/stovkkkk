const API_URL = '/api';

// --- Global State ---
let items = [];
let departments = [];
let currentReportType = 'issued'; // 'issued' or 'received'

// --- Initialization ---
document.addEventListener('DOMContentLoaded', () => {
    init();
});

async function init() {
    await fetchItems();
    await fetchDepartments();
    loadDashboard();

    // Set default dates
    const today = new Date().toISOString().split('T')[0];
    document.getElementById('stock-in-date').value = today;
    document.getElementById('stock-out-date').value = today;

    // Add first row to bulk entry
    addBulkRow();
}

// --- Navigation ---
function navigateTo(viewId) {
    // Hide all views
    document.querySelectorAll('.view').forEach(el => el.classList.remove('active'));
    document.querySelectorAll('.view').forEach(el => el.classList.add('hidden')); // Ensure specific hidden class used in HTML

    // Show target view
    const target = document.getElementById(`${viewId}-view`);
    if (target) {
        target.classList.remove('hidden');
        target.classList.add('active');
    }

    // Update Sidebar
    document.querySelectorAll('.nav-links li').forEach(el => el.classList.remove('active'));
    // Simple heuristic to highlight correct nav item
    const navItems = document.querySelectorAll('.nav-links li');
    if (viewId === 'dashboard') navItems[0].classList.add('active');
    if (viewId === 'items') {
        navItems[1].classList.add('active');
        loadItemsTable();
    }
    if (viewId === 'stock-in') {
        navItems[2].classList.add('active');
        populateDropdowns();
    }
    if (viewId === 'stock-out') {
        navItems[3].classList.add('active');
        populateDropdowns();
    }
    if (viewId === 'reports') navItems[4].classList.add('active');

    // Update Header
    document.getElementById('page-title').textContent = viewId.replace('-', ' ').toUpperCase();
}

// --- Data Fetching ---
async function fetchItems() {
    try {
        const res = await fetch(`${API_URL}/items`);
        items = await res.json();
    } catch (e) { console.error(e); }
}

async function fetchDepartments() {
    try {
        const res = await fetch(`${API_URL}/departments`);
        departments = await res.json();
    } catch (e) { console.error(e); }
}

function populateDropdowns() {
    // Stock Out Dept & Item
    const deptSelect = document.getElementById('stock-out-dept');
    deptSelect.innerHTML = '<option value="">Select Department</option>' +
        departments.map(d => `<option value="${d.id}">${d.name}</option>`).join('');

    const itemSelects = document.querySelectorAll('#stock-out-item, .bulk-item-select, #report-item');
    itemSelects.forEach(sel => {
        const currentVal = sel.value;
        const defaultText = sel.id === 'report-item' ? 'All Items' : 'Select Item';
        sel.innerHTML = `<option value="">${defaultText}</option>` +
            items.map(i => `<option value="${i.id}" data-unit="${i.unit}">${i.name} (Stock: ${i.total_quantity})</option>`).join('');
        if (currentVal) sel.value = currentVal;
    });

    const reportDept = document.getElementById('report-dept');
    reportDept.innerHTML = '<option value="">All Departments</option>' +
        departments.map(d => `<option value="${d.id}">${d.name}</option>`).join('');
}

// --- Dashboard ---
async function loadDashboard() {
    try {
        const res = await fetch(`${API_URL}/dashboard`);
        const data = await res.json();
        document.getElementById('stat-total-items').textContent = data.totalItems || 0;
        document.getElementById('stat-total-stock').textContent = data.totalStock || 0;
        document.getElementById('stat-today-in').textContent = data.todayIn || 0;
        document.getElementById('stat-today-out').textContent = data.todayOut || 0;
    } catch (e) {
        console.error("Dashboard error", e);
    }
}

// --- Items Management ---
async function loadItemsTable() {
    await fetchItems();
    const tbody = document.querySelector('#items-table tbody');
    tbody.innerHTML = items.map(i => `
        <tr>
            <td>${i.name}</td>
            <td>${i.unit}</td>
            <td>${i.total_quantity}</td>
        </tr>
    `).join('');
}

function openModal(id) {
    document.getElementById(id).classList.remove('hidden');
}

function closeModal(id) {
    document.getElementById(id).classList.add('hidden');
}

async function submitAddItem(e) {
    e.preventDefault();
    const name = document.getElementById('new-item-name').value;
    const unit = document.getElementById('new-item-unit').value;
    const qty = document.getElementById('new-item-qty').value;

    try {
        const res = await fetch(`${API_URL}/items`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, unit, total_quantity: parseInt(qty) })
        });
        if (res.ok) {
            alert('Item added!');
            closeModal('add-item-modal');
            loadItemsTable(); // Refresh
            fetchItems(); // global refresh
        } else {
            const err = await res.json();
            alert('Error: ' + err.error);
        }
    } catch (e) { alert('Failed to add item'); }
}

// --- Bulk Stock In ---
function addBulkRow() {
    const tbody = document.querySelector('#bulk-stock-table tbody');
    const tr = document.createElement('tr');
    tr.innerHTML = `
        <td>
            <select class="bulk-item-select" onchange="updateUnit(this)" required>
                <option value="">Select Item</option>
                ${items.map(i => `<option value="${i.id}" data-unit="${i.unit}">${i.name}</option>`).join('')}
            </select>
        </td>
        <td><input type="number" class="bulk-qty" min="1" required></td>
        <td><input type="text" class="bulk-unit" readonly></td>
        <td><button class="btn btn-danger sm" onclick="this.closest('tr').remove()"><i class="fa fa-trash"></i></button></td>
    `;
    tbody.appendChild(tr);
}

function updateUnit(select) {
    const unit = select.options[select.selectedIndex].getAttribute('data-unit');
    const row = select.closest('tr');
    row.querySelector('.bulk-unit').value = unit || '';
}

async function submitBulkStockIn() {
    const date = document.getElementById('stock-in-date').value;
    if (!date) return alert("Select Date");

    const rows = document.querySelectorAll('#bulk-stock-table tbody tr');
    const dataDetails = [];

    rows.forEach(r => {
        const itemId = r.querySelector('.bulk-item-select').value;
        const qty = r.querySelector('.bulk-qty').value;
        if (itemId && qty) {
            dataDetails.push({ item_id: parseInt(itemId), quantity: parseInt(qty) });
        }
    });

    if (dataDetails.length === 0) return alert("Please add at least one item.");

    try {
        const res = await fetch(`${API_URL}/stock-in/bulk`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ date, items: dataDetails })
        });

        if (res.ok) {
            alert("Stock Added Successfully!");
            // Reset form
            document.querySelector('#bulk-stock-table tbody').innerHTML = '';
            addBulkRow();
        } else {
            alert("Error saving stock.");
        }
    } catch (e) { alert("Network error"); }
}

// --- Stock Out ---
async function submitStockOut(e) {
    e.preventDefault();
    const date = document.getElementById('stock-out-date').value;
    const deptId = document.getElementById('stock-out-dept').value;
    const itemId = document.getElementById('stock-out-item').value;
    const qty = document.getElementById('stock-out-qty').value;
    const purpose = document.getElementById('stock-out-purpose').value;

    try {
        const res = await fetch(`${API_URL}/stock-out`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                date,
                item_id: itemId,
                dept_id: deptId,
                quantity: parseInt(qty),
                purpose
            })
        });
        const data = await res.json();
        if (res.ok) {
            alert("Stock Issued!");
            e.target.reset();
            document.getElementById('stock-out-date').value = new Date().toISOString().split('T')[0];
        } else {
            alert("Error: " + data.error);
        }
    } catch (e) { alert("Failed to issue stock"); }
}

// --- Reports ---
function switchReportTab(type) {
    currentReportType = type;
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    // active tab
    const tabs = document.querySelectorAll('.tab-btn');
    if (type === 'issued') tabs[0].classList.add('active');
    else tabs[1].classList.add('active');

    // Toggle filters
    const deptFilter = document.getElementById('dept-filter-group');
    if (type === 'issued') deptFilter.classList.remove('hidden');
    else deptFilter.classList.add('hidden');

    loadReportData();
}

async function loadReportData() {
    const start = document.getElementById('report-start').value;
    const end = document.getElementById('report-end').value;
    const itemId = document.getElementById('report-item').value;
    const deptId = document.getElementById('report-dept').value;

    // Headings
    const thead = document.getElementById('reports-table-head');
    const tbody = document.getElementById('reports-table-body');
    tbody.innerHTML = '<tr><td colspan="5">Loading...</td></tr>';

    let url = '';
    let params = new URLSearchParams();
    if (start) params.append('start_date', start);
    if (end) params.append('end_date', end);
    if (itemId) params.append('item_id', itemId);

    if (currentReportType === 'issued') {
        url = `${API_URL}/stock-out`;
        if (deptId) params.append('dept_id', deptId);

        thead.innerHTML = `
            <tr>
                <th>Date</th>
                <th>Item</th>
                <th>Department</th>
                <th>Quantity</th>
                <th>Purpose</th>
            </tr>
        `;
    } else {
        url = `${API_URL}/stock-in`;
        thead.innerHTML = `
            <tr>
                <th>Date</th>
                <th>Item</th>
                <th>Unit</th>
                <th>Quantity</th>
            </tr>
        `;
    }

    try {
        const res = await fetch(`${url}?${params.toString()}`);
        const data = await res.json();

        if (currentReportType === 'issued') {
            tbody.innerHTML = data.map(r => `
                <tr>
                    <td>${r.date}</td>
                    <td>${r.item_name}</td>
                    <td>${r.dept_name}</td>
                    <td>${r.quantity}</td>
                    <td>${r.purpose}</td>
                </tr>
            `).join('');
        } else {
            tbody.innerHTML = data.map(r => `
                <tr>
                    <td>${r.date}</td>
                    <td>${r.item_name}</td>
                    <td>${r.unit}</td>
                    <td>${r.quantity}</td>
                </tr>
            `).join('');
        }

        // Store for export
        window.lastReportData = data;
    } catch (e) {
        tbody.innerHTML = '<tr><td colspan="5">Error loading data</td></tr>';
    }
}

// --- Export ---
function exportReport(format) {
    if (!window.lastReportData || !window.lastReportData.length) return alert("No data to export");

    const data = window.lastReportData;
    const filename = `Report_${currentReportType}_${new Date().toISOString().split('T')[0]}`;

    if (format === 'excel') {
        const ws = XLSX.utils.json_to_sheet(data);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "Report");
        XLSX.writeFile(wb, `${filename}.xlsx`);
    } else if (format === 'pdf') {
        const { jsPDF } = window.jspdf;
        const doc = new jsPDF();

        doc.text(`${currentReportType.toUpperCase()} STOCK REPORT`, 14, 20);

        const headers = currentReportType === 'issued'
            ? [['Date', 'Item', 'Dept', 'Qty', 'Purpose']]
            : [['Date', 'Item', 'Unit', 'Qty']];

        const rows = currentReportType === 'issued'
            ? data.map(d => [d.date, d.item_name, d.dept_name, d.quantity, d.purpose])
            : data.map(d => [d.date, d.item_name, d.unit, d.quantity]);

        doc.autoTable({
            head: headers,
            body: rows,
            startY: 30,
        });

        doc.save(`${filename}.pdf`);
    }
}
