/* =============================================
   EXPENSE & BUDGET VISUALIZER
   Vanilla JS · Local Storage · Chart.js
   ============================================= */

'use strict';

// ── Constants ──────────────────────────────────
const STORAGE_KEY = 'budgetviz_transactions';

const CATEGORY_COLORS = {
  Food:      '#f59e0b',
  Transport: '#3b82f6',
  Fun:       '#8b5cf6',
};

// ── State ──────────────────────────────────────
let transactions = loadTransactions();
let spendingChart = null;

// ── DOM Refs ───────────────────────────────────
const form           = document.getElementById('transactionForm');
const itemNameInput  = document.getElementById('itemName');
const amountInput    = document.getElementById('amount');
const categorySelect = document.getElementById('category');

const nameError     = document.getElementById('nameError');
const amountError   = document.getElementById('amountError');
const categoryError = document.getElementById('categoryError');

const totalBalanceEl = document.getElementById('totalBalance');
const balanceStatsEl = document.getElementById('balanceStats');
const txCountEl      = document.getElementById('txCount');
const txListEl       = document.getElementById('transactionList');
const listEmptyEl    = document.getElementById('listEmpty');
const chartEmptyEl   = document.getElementById('chartEmpty');
const chartCanvas    = document.getElementById('spendingChart');
const chartLegendEl  = document.getElementById('chartLegend');

// ── Bootstrap ──────────────────────────────────
init();

function init() {
  form.addEventListener('submit', handleSubmit);
  renderAll();
}

// ── Storage ────────────────────────────────────
function loadTransactions() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
  } catch {
    return [];
  }
}

function saveTransactions() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(transactions));
}

// ── Form Handling ──────────────────────────────
function handleSubmit(e) {
  e.preventDefault();

  const name     = itemNameInput.value.trim();
  const amount   = parseFloat(amountInput.value);
  const category = categorySelect.value;

  if (!validateForm(name, amount, category)) return;

  const tx = {
    id:       Date.now().toString(),
    name,
    amount,
    category,
    createdAt: new Date().toISOString(),
  };

  transactions.unshift(tx);  // newest first
  saveTransactions();
  renderAll();
  form.reset();
  clearErrors();
}

function validateForm(name, amount, category) {
  let valid = true;

  if (!name) {
    showError(itemNameInput, nameError);
    valid = false;
  } else {
    clearError(itemNameInput, nameError);
  }

  if (!amount || amount <= 0 || isNaN(amount)) {
    showError(amountInput, amountError);
    valid = false;
  } else {
    clearError(amountInput, amountError);
  }

  if (!category) {
    showError(categorySelect, categoryError);
    valid = false;
  } else {
    clearError(categorySelect, categoryError);
  }

  return valid;
}

function showError(input, errorEl) {
  input.classList.add('error');
  errorEl.classList.add('visible');
}

function clearError(input, errorEl) {
  input.classList.remove('error');
  errorEl.classList.remove('visible');
}

function clearErrors() {
  clearError(itemNameInput, nameError);
  clearError(amountInput, amountError);
  clearError(categorySelect, categoryError);
}

// ── Delete ─────────────────────────────────────
function deleteTransaction(id) {
  transactions = transactions.filter(tx => tx.id !== id);
  saveTransactions();
  renderAll();
}

// ── Render All ─────────────────────────────────
function renderAll() {
  renderBalance();
  renderList();
  renderChart();
}

// ── Balance ────────────────────────────────────
function renderBalance() {
  const total = transactions.reduce((sum, tx) => sum + tx.amount, 0);
  totalBalanceEl.textContent = formatRupiah(total);

  // Category breakdown pills
  const byCategory = groupByCategory();
  const pills = Object.entries(byCategory)
    .map(([cat, val]) => `<span class="stat-pill">${cat}: ${formatRupiah(val)}</span>`)
    .join('');

  const countPill = `<span class="stat-pill">${transactions.length} transaction${transactions.length !== 1 ? 's' : ''}</span>`;

  balanceStatsEl.innerHTML = countPill + pills;
  txCountEl.textContent = transactions.length;
}

// ── Transaction List ───────────────────────────
function renderList() {
  // Remove existing tx items (keep the empty-state li)
  Array.from(txListEl.querySelectorAll('.tx-item')).forEach(el => el.remove());

  if (transactions.length === 0) {
    listEmptyEl.classList.remove('hidden');
    return;
  }

  listEmptyEl.classList.add('hidden');

  transactions.forEach(tx => {
    const li = document.createElement('li');
    li.className = 'tx-item';
    li.dataset.id = tx.id;

    const color  = CATEGORY_COLORS[tx.category] || '#94a3b8';
    const tagCls = tx.category.toLowerCase();

    li.innerHTML = `
      <span class="tx-category-dot" style="background:${color}"></span>
      <div class="tx-info">
        <p class="tx-name">${escapeHtml(tx.name)}</p>
        <div class="tx-meta">
          <span class="tx-category-tag ${tagCls}">${tx.category}</span>
        </div>
      </div>
      <span class="tx-amount">${formatRupiah(tx.amount)}</span>
      <button class="btn-delete" aria-label="Delete transaction">Delete</button>
    `;

    li.querySelector('.btn-delete').addEventListener('click', () => {
      li.style.transition = 'opacity .18s, transform .18s';
      li.style.opacity    = '0';
      li.style.transform  = 'translateX(12px)';
      setTimeout(() => deleteTransaction(tx.id), 180);
    });

    txListEl.appendChild(li);
  });
}

// ── Pie Chart ──────────────────────────────────
function renderChart() {
  const byCategory = groupByCategory();
  const labels  = Object.keys(byCategory);
  const data    = Object.values(byCategory);
  const colors  = labels.map(l => CATEGORY_COLORS[l] || '#94a3b8');
  const hasData = data.length > 0;

  // Toggle canvas / empty state
  chartCanvas.style.display = hasData ? 'block' : 'none';
  chartEmptyEl.style.display = hasData ? 'none' : 'flex';

  // Legend
  renderLegend(labels, colors, data);

  if (!hasData) {
    if (spendingChart) { spendingChart.destroy(); spendingChart = null; }
    return;
  }

  const chartData = {
    labels,
    datasets: [{
      data,
      backgroundColor: colors,
      borderColor:     '#ffffff',
      borderWidth:     3,
      hoverOffset:     10,
    }],
  };

  const chartOptions = {
    responsive:          true,
    maintainAspectRatio: true,
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          label: ctx => ` ${ctx.label}: ${formatRupiah(ctx.parsed)} (${calcPercent(ctx.parsed, data)}%)`,
        },
      },
    },
    animation: { animateRotate: true, duration: 400 },
  };

  if (spendingChart) {
    // Update in-place for smooth animation
    spendingChart.data    = chartData;
    spendingChart.options = chartOptions;
    spendingChart.update();
  } else {
    spendingChart = new Chart(chartCanvas, {
      type:    'pie',
      data:    chartData,
      options: chartOptions,
    });
  }
}

function renderLegend(labels, colors, data) {
  if (labels.length === 0) {
    chartLegendEl.innerHTML = '';
    return;
  }

  const total = data.reduce((s, v) => s + v, 0);

  chartLegendEl.innerHTML = labels.map((label, i) => `
    <div class="legend-item">
      <span class="legend-dot" style="background:${colors[i]}"></span>
      <span>${label}</span>
      <span style="color:#1e293b;font-weight:700">${calcPercent(data[i], data)}%</span>
    </div>
  `).join('');
}

// ── Helpers ────────────────────────────────────
function groupByCategory() {
  return transactions.reduce((acc, tx) => {
    acc[tx.category] = (acc[tx.category] || 0) + tx.amount;
    return acc;
  }, {});
}

function formatRupiah(amount) {
  return 'Rp ' + Math.round(amount).toLocaleString('id-ID');
}

function calcPercent(value, allValues) {
  const total = allValues.reduce((s, v) => s + v, 0);
  if (total === 0) return 0;
  return Math.round((value / total) * 100);
}

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
