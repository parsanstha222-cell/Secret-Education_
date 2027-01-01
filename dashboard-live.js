import { getSupabase } from './supabase.js';
import { getSession } from './auth.js';

const root = document.getElementById('view');
const chartInstances = [];
let requestNumber = 0;

const number = (value) => Number(value || 0);

const sum = (rows, field) =>
  rows.reduce((total, row) => total + number(row[field]), 0);

const escapeHtml = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[character]));

const formatMoney = (value) =>
  `NPR ${number(value).toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2
  })}`;

const formatNumber = (value) =>
  number(value).toLocaleString('en-IN');

function isDashboardActive() {
  return document.querySelector('#mainNav button.active')
    ?.dataset.page === 'dashboard';
}

function destroyCharts() {
  while (chartInstances.length) {
    const chart = chartInstances.pop();
    try {
      chart.destroy();
    } catch (error) {
      console.warn('Chart cleanup:', error);
    }
  }
}

function monthSeries(count = 12) {
  const now = new Date();
  const months = [];

  for (let offset = count - 1; offset >= 0; offset -= 1) {
    const date = new Date(
      now.getFullYear(),
      now.getMonth() - offset,
      1
    );

    const key =
      `${date.getFullYear()}-${String(
        date.getMonth() + 1
      ).padStart(2, '0')}`;

    months.push({
      key,
      label: date.toLocaleDateString('en-US', {
        month: 'short'
      })
    });
  }

  return months;
}

function monthValue(rows, monthKey, field) {
  const row = rows.find(
    (item) => String(item.month_start || '').slice(0, 7) === monthKey
  );

  return number(row?.[field]);
}

function kpiCard(label, value, icon, accent, tint, foot) {
  return `
    <section class="kpi"
      style="--accent:${accent};--tint:${tint}">
      <div class="kpi-top">
        ${escapeHtml(label)}
        <span class="kpi-icon">${icon}</span>
      </div>
      <div class="kpi-value">${value}</div>
      <div class="kpi-foot">${escapeHtml(foot)}</div>
    </section>
  `;
}

function miniStat(label, value) {
  return `
    <div class="mini-stat">
      <small>${escapeHtml(label)}</small>
      <strong>${value}</strong>
    </div>
  `;
}

function panel(title, subtitle, chartId, empty = false) {
  return `
    <section class="panel">
      <div class="panel-head">
        <div>
          <div class="panel-title">${escapeHtml(title)}</div>
          <div class="panel-sub">${escapeHtml(subtitle)}</div>
        </div>
      </div>

      ${
        empty
          ? `
            <div class="empty-note">
              No transactions recorded yet.
              This chart will update automatically when real
              financial records are added.
            </div>
          `
          : ''
      }

      <div class="chart-wrap">
        <canvas
          id="${chartId}"
          aria-label="${escapeHtml(title)}">
        </canvas>
      </div>
    </section>
  `;
}
function drawChart(id, type, labels, datasets, extraOptions = {}) {
  const canvas = document.getElementById(id);

  if (!canvas || !window.Chart) {
    console.error(`Chart unavailable: ${id}`);
    return;
  }

  const safeLabels =
    Array.isArray(labels) && labels.length
      ? labels
      : ['No data yet'];

  const safeDatasets = datasets.map((dataset) => ({
    ...dataset,
    data:
      Array.isArray(dataset.data) && dataset.data.length
        ? dataset.data
        : [0]
  }));

  const isCircular =
    type === 'doughnut' || type === 'pie';

  const options = {
    responsive: true,
    maintainAspectRatio: false,

    interaction: {
      intersect: false,
      mode: 'index'
    },

    plugins: {
      legend: {
        display: true,
        position: isCircular ? 'bottom' : 'top',

        labels: {
          usePointStyle: true,
          boxWidth: 8,
          padding: 14,
          font: { size: 10 }
        }
      },

      tooltip: {
        callbacks: {
          label(context) {
            const value =
              context.parsed?.y ?? context.parsed ?? 0;

            return `${context.dataset.label || context.label}: ${formatMoney(value)}`;
          }
        }
      }
    },

    scales: isCircular
      ? {}
      : {
          x: {
            grid: { display: false },
            ticks: { font: { size: 10 } }
          },

          y: {
            beginAtZero: true,
            ticks: {
              font: { size: 10 },
              callback: (value) => formatNumber(value)
            }
          }
        },

    ...extraOptions
  };

  const chart = new window.Chart(
    canvas.getContext('2d'),
    {
      type,
      data: {
        labels: safeLabels,
        datasets: safeDatasets
      },
      options
    }
  );

  chartInstances.push(chart);
}

async function getOrganizationId(client) {
  const { data, error } =
    await client.rpc('current_org_id');

  if (error) {
    throw new Error(
      `Could not determine the active organization: ${error.message}`
    );
  }

  const organizationId =
    Array.isArray(data) ? data[0] : data;

  if (!organizationId) {
    throw new Error(
      'No active organization is linked to this account. Check the active owner profile.'
    );
  }

  return organizationId;
}

async function readView(
  client,
  viewName,
  organizationId,
  orderColumn
) {
  let query = client
    .from(viewName)
    .select('*')
    .eq('organization_id', organizationId);

  if (orderColumn) {
    query = query.order(orderColumn, {
      ascending: true
    });
  }

  const { data, error } = await query;

  return {
    rows: data || [],
    error: error
      ? `${viewName}: ${error.message}`
      : null
  };
}

async function loadDashboardData() {
  const client = getSupabase();

  if (!client) {
    throw new Error(
      'Supabase is not configured. Check config.js.'
    );
  }

  const session = await getSession();

  if (!session) return null;

  const organizationId =
    await getOrganizationId(client);

  const viewNames = [
    ['dashboard_fee_summary', null],
    ['dashboard_salary_summary', null],
    ['dashboard_monthly_activity', 'month_start'],
    ['dashboard_fee_monthly', 'month_start'],
    ['dashboard_admissions_monthly', 'month_start'],
    ['dashboard_expense_categories_monthly', 'month_start'],
    ['dashboard_revenue_by_course', 'course_name'],
    ['dashboard_salary_monthly', 'month_start'],
    ['dashboard_budget_monthly', 'month_start']
  ];

  const results = await Promise.all(
    viewNames.map(async ([name, orderColumn]) => {
      const result = await readView(
        client,
        name,
        organizationId,
        orderColumn
      );

      return [name, result];
    })
  );

  const views = Object.fromEntries(
    results.map(([name, result]) => [
      name,
      result.rows
    ])
  );

  const errors = results
    .map(([, result]) => result.error)
    .filter(Boolean);

  const {
    count: studentCount,
    error: studentError
  } = await client
    .from('students')
    .select('id', {
      count: 'exact',
      head: true
    })
    .eq('organization_id', organizationId);

  if (studentError) {
    errors.push(
      `students count: ${studentError.message}`
    );
  }

  return {
    ...views,
    studentCount: studentCount || 0,
    errors
  };
}

function renderDashboard(data) {
  const fee =
    data.dashboard_fee_summary[0] || {};

  const salary =
    data.dashboard_salary_summary[0] || {};

  const activity =
    data.dashboard_monthly_activity;

  const totalRevenue =
    sum(activity, 'recognised_revenue');

  const totalExpenses =
    sum(activity, 'recognised_expenses');

  const netResult =
    totalRevenue - totalExpenses;

  const months = monthSeries(12);

  const monthlyCash = monthValue(
    activity,
    months[months.length - 1].key,
    'net_cash_movement'
  );

  const latestExpenseMonth =
    data.dashboard_expense_categories_monthly
      .reduce(
        (latest, row) =>
          !latest || row.month_start > latest
            ? row.month_start
            : latest,
        null
      );

  const latestExpenseCategories =
    latestExpenseMonth
      ? data.dashboard_expense_categories_monthly
          .filter(
            (row) => row.month_start === latestExpenseMonth
          )
      : [];

  const courses = [
    ...data.dashboard_revenue_by_course
  ]
    .sort(
      (a, b) =>
        number(b.recognised_revenue) -
        number(a.recognised_revenue)
    )
    .slice(0, 7);

  const refreshTime = new Date().toLocaleString(
    'en-NP',
    {
      timeZone: 'Asia/Kathmandu',
      dateStyle: 'medium',
      timeStyle: 'short'
    }
  );

  destroyCharts();

  root.innerHTML = `
    <div class="page">

      <div class="page-head">
        <div>
          <div class="eyebrow">
            Secret Education / Live workspace
          </div>

          <h2>Financial Dashboard</h2>

          <p>
            Organisation-scoped figures from your
            Supabase database. Currency: NPR.
          </p>
        </div>

        <button
          class="btn btn-primary"
          type="button"
          data-live-refresh>
          ↻ Refresh data
        </button>
      </div>

      <div class="notice">
        Live dashboard · Read-only summary ·
        Last refreshed ${escapeHtml(refreshTime)}.
        Financial totals are calculated from existing
        posted journal, invoice, payment and payroll records.
        No sample data is used.
      </div>

      ${
        data.errors.length
          ? `<div class="notice" role="status">
              Some dashboard sections could not be loaded:
              ${escapeHtml(data.errors.join(' | '))}.
              Other available figures are still shown.
            </div>`
          : ''
      }

      <div class="grid kpis">

        ${kpiCard(
          'Recognised Revenue',
          formatMoney(totalRevenue),
          '↗',
          '#159b72',
          '#e6f7f1',
          'Posted journal income across all available periods'
        )}

        ${kpiCard(
          'Recognised Expenses',
          formatMoney(totalExpenses),
          '↘',
          '#de555e',
          '#fff0f1',
          'Posted journal expenses across all available periods'
        )}

        ${kpiCard(
          'Net Result',
          formatMoney(netResult),
          '◈',
          netResult >= 0 ? '#294fd5' : '#de555e',
          '#edf1ff',
          'Recognised revenue less recognised expenses'
        )}

        ${kpiCard(
          'Outstanding Fees',
          formatMoney(fee.total_outstanding),
          '◷',
          '#c98726',
          '#fff5e6',
          `${formatNumber(fee.invoice_count)} invoices in the fee summary`
        )}

      </div>

      <div class="grid section-stats">
        ${miniStat(
          'Total Students',
          formatNumber(data.studentCount)
        )}

        ${miniStat(
          'Total Fee Invoiced',
          formatMoney(fee.total_invoiced)
        )}

        ${miniStat(
          'Total Fee Collected',
          formatMoney(fee.total_collected)
        )}

        ${miniStat(
          'Salary Payable',
          formatMoney(salary.salary_payable)
        )}
      </div>

      <div class="grid two-col">

        ${panel(
          'Recognised Revenue vs Expenses',
          'Monthly values from posted journal entries',
          'liveIncomeExpenseChart',
          activity.length === 0
        )}

        ${panel(
          'Monthly Fee Collection',
          'Posted payments received each month',
          'liveFeeCollectionChart',
          data.dashboard_fee_monthly.length === 0
        )}

      </div>

      <div class="grid lower-grid">

        ${panel(
          'Student Admissions',
          'New admissions by month',
          'liveAdmissionsChart',
          data.dashboard_admissions_monthly.length === 0
        )}

        ${panel(
          'Salary Payable vs Paid',
          'Monthly payroll accrual and payment totals',
          'liveSalaryChart',
          data.dashboard_salary_monthly.length === 0
        )}

      </div>

      <div class="grid lower-grid">

        ${panel(
          'Revenue by Course',
          'Posted course invoice totals',
          'liveCourseRevenueChart',
          courses.length === 0
        )}

        ${panel(
          'Expense Categories',
          latestExpenseMonth
            ? `Approved expenses · ${escapeHtml(latestExpenseMonth)}`
            : 'Approved expenses by category',
          'liveExpenseCategoryChart',
          latestExpenseCategories.length === 0
        )}

      </div>

      <div class="grid lower-grid">

        ${panel(
          'Budget vs Actual',
          'Approved monthly budgets compared with approved expenses',
          'liveBudgetChart',
          data.dashboard_budget_monthly.length === 0
        )}

        <section class="panel">
          <div class="panel-head">
            <div>
              <div class="panel-title">Cash Movement</div>
              <div class="panel-sub">
                Net movement recorded in the current month
              </div>
            </div>
          </div>

          <div class="kpi-value">
            ${formatMoney(monthlyCash)}
          </div>

          <div class="notice">
            This is monthly net cash movement from posted
            journal lines using the configured cash and bank
            account codes. It is not the current cash or bank
            account balance.
          </div>

          <div class="panel-sub">
            Outstanding staff advances:
            <strong>
              ${formatMoney(salary.advance_outstanding)}
            </strong>
          </div>
        </section>

      </div>

    </div>
  `;

  drawDashboardCharts(
    data,
    months,
    courses,
    latestExpenseCategories
  );
}

function drawDashboardCharts(
  data,
  months,
  courses,
  expenseCategories
) {
  const activity =
    data.dashboard_monthly_activity;

  const feeRows =
    data.dashboard_fee_monthly;

  const admissionsRows =
    data.dashboard_admissions_monthly;

  const salaryRows =
    data.dashboard_salary_monthly;

  const budgetRows =
    data.dashboard_budget_monthly;

  const labels = months.map(
    (month) => month.label
  );

  const keys = months.map(
    (month) => month.key
  );

  drawChart(
    'liveIncomeExpenseChart',
    'line',
    labels,
    [
      {
        label: 'Recognised Revenue',
        data: keys.map(
          (key) =>
            monthValue(
              activity,
              key,
              'recognised_revenue'
            )
        ),
        borderColor: '#159b72',
        backgroundColor: '#159b7220',
        tension: 0.3,
        fill: true
      },

      {
        label: 'Recognised Expenses',
        data: keys.map(
          (key) =>
            monthValue(
              activity,
              key,
              'recognised_expenses'
            )
        ),
        borderColor: '#de555e',
        backgroundColor: '#de555e20',
        tension: 0.3,
        fill: true
      }
    ]
  );

  drawChart(
    'liveFeeCollectionChart',
    'bar',
    labels,
    [
      {
        label: 'Fee Collected',
        data: keys.map(
          (key) =>
            monthValue(
              feeRows,
              key,
              'amount_collected'
            )
        ),
        backgroundColor: '#4267ed',
        borderRadius: 5
      }
    ]
  );

  drawChart(
    'liveAdmissionsChart',
    'bar',
    labels,
    [
      {
        label: 'Admissions',
        data: keys.map(
          (key) =>
            monthValue(
              admissionsRows,
              key,
              'admission_count'
            )
        ),
        backgroundColor: '#8b78d7',
        borderRadius: 5
      }
    ]
  );

  drawChart(
    'liveSalaryChart',
    'bar',
    labels,
    [
      {
        label: 'Salary Payable',
        data: keys.map(
          (key) =>
            monthValue(
              salaryRows,
              key,
              'salary_payable'
            )
        ),
        backgroundColor: '#4267ed',
        borderRadius: 4
      },

      {
        label: 'Salary Paid',
        data: keys.map(
          (key) =>
            monthValue(
              salaryRows,
              key,
              'salary_paid'
            )
        ),
        backgroundColor: '#159b72',
        borderRadius: 4
      }
    ]
  );

  drawChart(
    'liveCourseRevenueChart',
    'bar',
    courses.map(
      (row) => row.course_name
    ),
    [
      {
        label: 'Recognised Revenue',
        data: courses.map(
          (row) => number(row.recognised_revenue)
        ),
        backgroundColor: '#4267ed',
        borderRadius: 4
      }
    ],
    { indexAxis: 'y' }
  );

  drawChart(
    'liveExpenseCategoryChart',
    'doughnut',
    expenseCategories.map(
      (row) => row.category_name
    ),
    [
      {
        label: 'Approved Expenses',
        data: expenseCategories.map(
          (row) => number(row.amount)
        ),
        backgroundColor: [
          '#4267ed',
          '#159b72',
          '#e3a340',
          '#de555e',
          '#8b78d7',
          '#42a5b8',
          '#8492a6'
        ]
      }
    ]
  );

  drawChart(
    'liveBudgetChart',
    'bar',
    keys.map(
      (key, index) => months[index].label
    ),
    [
      {
        label: 'Budget',
        data: keys.map(
          (key) =>
            monthValue(
              budgetRows,
              key,
              'budget_amount'
            )
        ),
        backgroundColor: '#9aa9ef',
        borderRadius: 4
      },

      {
        label: 'Actual',
        data: keys.map(
          (key) =>
            monthValue(
              budgetRows,
              key,
              'actual_amount'
            )
        ),
        backgroundColor: '#159b72',
        borderRadius: 4
      }
    ]
  );
}

function renderLoadError(error) {
  destroyCharts();

  root.innerHTML = `
    <div class="page">

      <div class="page-head">
        <div>
          <div class="eyebrow">
            Secret Education / Live workspace
          </div>

          <h2>Dashboard data unavailable</h2>

          <p>
            The website is signed in, but the live dashboard
            could not read the organisation data.
          </p>
        </div>

        <button
          class="btn btn-primary"
          type="button"
          data-live-refresh>
          ↻ Try again
        </button>
      </div>

      <div class="notice" role="alert">
        ${escapeHtml(
          error?.message ||
          'An unexpected error occurred.'
        )}
      </div>

      <p class="muted">
        No local or sample financial figures have been substituted.
      </p>

    </div>
  `;
}

async function refreshDashboard() {
  if (!isDashboardActive()) return;

  const thisRequest = ++requestNumber;

  root.innerHTML = `
    <div class="page">
      <div class="notice">
        Loading live financial data from Supabase…
      </div>
    </div>
  `;

  try {
    const data = await loadDashboardData();

    if (
      thisRequest !== requestNumber ||
      !isDashboardActive() ||
      !data
    ) return;

    renderDashboard(data);

  } catch (error) {
    console.error('Live dashboard error:', error);

    if (
      thisRequest === requestNumber &&
      isDashboardActive()
    ) {
      renderLoadError(error);
    }
  }
}

document.addEventListener('click', (event) => {
  const navButton = event.target.closest(
    '#mainNav button[data-page]'
  );

  if (navButton) {
    if (navButton.dataset.page === 'dashboard') {
      window.setTimeout(refreshDashboard, 0);
    } else {
      requestNumber += 1;
      destroyCharts();
    }
  }

  if (
    event.target.closest('[data-live-refresh]')
  ) {
    refreshDashboard();
  }
});

const initialSession = await getSession();

if (
  initialSession &&
  isDashboardActive()
) {
  await refreshDashboard();
}
