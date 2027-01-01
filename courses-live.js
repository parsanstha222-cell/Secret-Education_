
import { getSupabase } from './supabase.js';
import { getSession } from './auth.js';

const root = document.getElementById('view');

let loadingRequest = 0;
let savingCourse = false;

const number = (value) => Number(value || 0);

const escapeHtml = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[character]);

const formatMoney = (value) =>
  `NPR ${number(value).toLocaleString('en-IN', {
    maximumFractionDigits: 2
  })}`;

function showMessage(message) {
  const toast = document.getElementById('toast');

  if (!toast) {
    alert(message);
    return;
  }

  toast.textContent = message;
  toast.classList.add('show');

  window.setTimeout(() => {
    toast.classList.remove('show');
  }, 3000);
}

function isCoursesActive() {
  return document.querySelector(
    '#mainNav button.active'
  )?.dataset.page === 'courses';
}

async function getAuthenticatedClient() {
  const client = getSupabase();

  if (!client) {
    throw new Error(
      'Supabase is not configured. Check supabase.js and config.js.'
    );
  }

  const session = await getSession();

  if (!session) {
    throw new Error(
      'Your session has expired. Please log in again.'
    );
  }

  return client;
}

async function getOrganizationId(client) {
  const { data, error } = await client.rpc(
    'current_org_id'
  );

  if (error) {
    throw new Error(
      `Unable to identify organization: ${error.message}`
    );
  }

  const organizationId =
    Array.isArray(data) ? data[0] : data;

  if (!organizationId) {
    throw new Error(
      'No active organization is linked to this account.'
    );
  }

  return organizationId;
}

async function fetchCourses() {
  const client = await getAuthenticatedClient();

  const organizationId =
    await getOrganizationId(client);

  const { data, error } = await client
    .from('courses')
    .select(`
      id,
      organization_id,
      code,
      name,
      category,
      level,
      duration_months,
      default_fee,
      description,
      is_active,
      created_at
    `)
    .eq('organization_id', organizationId)
    .order('name', {
      ascending: true
    });

  if (error) {
    throw new Error(
      `Unable to load courses: ${error.message}`
    );
  }

  return data || [];
}

function renderCourseRows(courses) {
  return courses.map((course) => `
    <tr data-search="${escapeHtml(
      [
        course.code,
        course.name,
        course.category,
        course.level
      ].join(' ').toLowerCase()
    )}">

      <td>
        <strong>${escapeHtml(course.code)}</strong>
      </td>

      <td>
        <div class="person">
          <div class="person-avatar">
            ${escapeHtml(
              String(course.name || 'C')
                .trim()
                .split(/\s+/)
                .slice(0, 2)
                .map((part) => part[0] || '')
                .join('')
                .toUpperCase()
            )}
          </div>

          <div>
            <strong>${escapeHtml(course.name)}</strong>
            <small>
              ${escapeHtml(course.description || 'Course programme')}
            </small>
          </div>
        </div>
      </td>

      <td>${escapeHtml(course.category || 'Other')}</td>

      <td>${escapeHtml(course.level || '—')}</td>

      <td>
        ${
          course.duration_months
            ? `${formatMoney(course.duration_months).replace('NPR ', '')} months`
            : '—'
        }
      </td>

      <td><strong>${formatMoney(course.default_fee)}</strong></td>

      <td>
        <span class="status ${course.is_active ? 'active' : 'overdue'}">
          ${course.is_active ? 'Active' : 'Inactive'}
        </span>
      </td>

    </tr>
  `).join('');
}

function renderCoursesPage(courses) {
  const activeCourses = courses.filter(
    (course) => course.is_active
  ).length;

  root.innerHTML = `
    <div class="page">

      <div class="page-head">
        <div>
          <div class="eyebrow">
            Secret Education / Courses & Batches
          </div>

          <h2>Courses & Batches</h2>

          <p>
            Academic programmes loaded directly from Supabase.
          </p>
        </div>

        <div class="filter-row">

          <button
            class="btn btn-light"
            type="button"
            data-courses-refresh>
            ↻ Refresh
          </button>

          <button
            class="btn btn-primary"
            type="button"
            onclick="openModal('course')">
            ＋ Add course
          </button>

        </div>
      </div>

      <div class="notice">
        Live academic catalogue · Course creation uses the
        secured create_course() database function.
        Existing course records are read-only in this module.
      </div>

      <div class="grid section-stats">

        <div class="mini-stat">
          <small>Total courses</small>
          <strong>${courses.length}</strong>
        </div>

        <div class="mini-stat">
          <small>Active courses</small>
          <strong>${activeCourses}</strong>
        </div>

        <div class="mini-stat">
          <small>Inactive courses</small>
          <strong>${courses.length - activeCourses}</strong>
        </div>

      </div>

      <div class="toolbar">

        <div class="search">
          <input
            id="tableSearch"
            type="search"
            placeholder="Search course code or name"
            oninput="filterTable()">
        </div>

      </div>

      <section class="panel table-panel">

        <div class="panel-head">
          <div>
            <div class="panel-title">
              Academic Course Catalogue
            </div>

            <div class="panel-sub">
              Organization-scoped course records.
            </div>
          </div>

          <span class="panel-sub">
            ${courses.length} records
          </span>
        </div>

        ${
          courses.length
            ? `
              <div class="table-wrap">

                <table>

                  <thead>
                    <tr>
                      <th>Course Code</th>
                      <th>Course Name</th>
                      <th>Category</th>
                      <th>Level</th>
                      <th>Duration</th>
                      <th>Default Fee</th>
                      <th>Status</th>
                    </tr>
                  </thead>

                  <tbody id="tableBody">
                    ${renderCourseRows(courses)}
                  </tbody>

                </table>

              </div>
            `
            : `
              <div class="empty-state">
                <div class="big">▧</div>

                <strong>No courses created yet</strong>

                <p>
                  Add your first academic programme to
                  begin student enrolment.
                </p>

                <button
                  class="btn btn-primary"
                  type="button"
                  onclick="openModal('course')">
                  ＋ Add first course
                </button>
              </div>
            `
        }

      </section>

    </div>
  `;
}

function renderLoading() {
  root.innerHTML = `
    <div class="page">
      <div class="notice">
        Loading academic courses from Supabase...
      </div>
    </div>
  `;
}

function renderError(error) {
  root.innerHTML = `
    <div class="page">

      <div class="page-head">
        <div>
          <div class="eyebrow">
            Secret Education / Courses
          </div>

          <h2>Course records unavailable</h2>

          <p>
            Unable to load academic course records.
          </p>
        </div>

        <button
          class="btn btn-primary"
          type="button"
          data-courses-refresh>
          ↻ Try again
        </button>

      </div>

      <div class="notice" role="alert">
        ${escapeHtml(error?.message || 'Unexpected error.')}
      </div>

    </div>
  `;
}

async function loadCoursesPage() {
  if (!isCoursesActive()) return;

  const request = ++loadingRequest;

  renderLoading();

  try {
    const courses = await fetchCourses();

    if (
      request !== loadingRequest ||
      !isCoursesActive()
    ) {
      return;
    }

    renderCoursesPage(courses);

  } catch (error) {
    console.error('Course loading error:', error);

    if (
      request === loadingRequest &&
      isCoursesActive()
    ) {
      renderError(error);
    }
  }
}

function configureCourseModal() {
  const form = document.getElementById('recordForm');

  if (!form) return;

  form.dataset.liveCourseForm = 'true';

  const modalTitle = document.getElementById('modalTitle');

  if (modalTitle) {
    modalTitle.textContent = 'Add course / batch';
  }

  const modalBody = document.getElementById('modalBody');

  modalBody.innerHTML = `
    <div class="form-grid">

      <div class="field">
        <label>Course Code *</label>
        <input
          name="liveCourseCode"
          type="text"
          maxlength="40"
          placeholder="Example: PLUS2-2027"
          required>
      </div>

      <div class="field">
        <label>Course Name *</label>
        <input
          name="liveCourseName"
          type="text"
          maxlength="150"
          placeholder="Example: +2 New Batch"
          required>
      </div>

      <div class="field">
        <label>Category *</label>
        <select name="liveCourseCategory" required>
          <option value="Other">Other</option>
          <option value="+2">+2</option>
          <option value="NEB">NEB</option>
          <option value="Bachelor">Bachelor</option>
          <option value="Master">Master</option>
          <option value="Professional">Professional</option>
        </select>
      </div>

      <div class="field">
        <label>Level</label>
        <input
          name="liveCourseLevel"
          type="text"
          maxlength="80"
          placeholder="Example: Grade 11 / Grade 12">
      </div>

      <div class="field">
        <label>Duration (Months)</label>
        <input
          name="liveCourseDuration"
          type="number"
          min="1"
          step="1"
          placeholder="Example: 3">
      </div>

      <div class="field">
        <label>Default Course Fee (NPR)</label>
        <input
          name="liveCourseFee"
          type="number"
          min="0"
          step="0.01"
          value="0">
      </div>

      <div class="field full">
        <label>Description</label>
        <textarea
          name="liveCourseDescription"
          placeholder="Course details and information"></textarea>
      </div>

    </div>

    <div class="notice" style="margin-top:15px">
      Course records are created in Supabase.
      Editing and deleting courses are not enabled
      in this module.
    </div>

    <p class="help">
      Course code must be unique within your organization.
      All financial amounts are in NPR.
    </p>
  `;
}

/*
 * Preserve the existing modal and intercept only
 * the Course modal. Do not change other modules.
 */

const previousOpenModal = window.openModal;

if (typeof previousOpenModal === 'function') {
  window.openModal = function (type, ...args) {
    const result = previousOpenModal.call(this, type, ...args);

    const form = document.getElementById('recordForm');

    if (form) {
      form.dataset.liveCourseForm = 'false';
    }

    if (type === 'course') {
      configureCourseModal();
    }

    return result;
  };
}

async function saveCourse(form) {
  if (savingCourse) return;

  const data = new FormData(form);

  const code = String(
    data.get('liveCourseCode') || ''
  ).trim();

  const name = String(
    data.get('liveCourseName') || ''
  ).trim();

  const category = String(
    data.get('liveCourseCategory') || 'Other'
  ).trim();

  const level = String(
    data.get('liveCourseLevel') || ''
  ).trim();

  const durationText = String(
    data.get('liveCourseDuration') || ''
  ).trim();

  const feeText = String(
    data.get('liveCourseFee') || '0'
  ).trim();

  const description = String(
    data.get('liveCourseDescription') || ''
  ).trim();

  if (!code || !name) {
    showMessage('Course code and course name are required.');
    return;
  }

  const duration = durationText
    ? Number(durationText)
    : null;

  const fee = Number(feeText || 0);

  if (
    duration !== null &&
    (!Number.isInteger(duration) || duration <= 0)
  ) {
    showMessage('Duration must be a positive whole number of months.');
    return;
  }

  if (!Number.isFinite(fee) || fee < 0) {
    showMessage('Enter a valid non-negative course fee.');
    return;
  }

  const submitButton = form.querySelector(
    'button[type="submit"]'
  );

  savingCourse = true;

  if (submitButton) {
    submitButton.disabled = true;
    submitButton.textContent = 'Saving...';
  }

  try {
    const client = await getAuthenticatedClient();

    const { data: courseId, error } = await client.rpc(
      'create_course',
      {
        p_code: code,
        p_name: name,
        p_category: category,
        p_level: level || null,
        p_duration_months: duration,
        p_default_fee: fee,
        p_description: description || null
      }
    );

    if (error) {
      throw new Error(error.message);
    }

    if (!courseId) {
      throw new Error(
        'Course creation returned no course ID.'
      );
    }

    if (typeof window.closeModal === 'function') {
      window.closeModal();
    } else {
      document.getElementById(
        'modalBackdrop'
      )?.classList.remove('show');

      form.reset();
    }

    showMessage('Course successfully created in Supabase.');

    if (isCoursesActive()) {
      await loadCoursesPage();
    }

  } catch (error) {
    console.error('Course creation error:', error);

    showMessage(
      `Course creation failed: ${error.message}`
    );

  } finally {
    savingCourse = false;

    if (submitButton?.isConnected) {
      submitButton.disabled = false;
      submitButton.textContent = 'Save record';
    }
  }
}

/*
 * Capture Course submissions before the old
 * Local Storage submit handler can process them.
 */

document.addEventListener(
  'submit',
  async (event) => {
    const form = event.target;

    if (
      form?.id !== 'recordForm' ||
      form.dataset.liveCourseForm !== 'true'
    ) {
      return;
    }

    event.preventDefault();
    event.stopImmediatePropagation();

    await saveCourse(form);
  },
  true
);

document.addEventListener('click', (event) => {
  const navButton = event.target.closest(
    '#mainNav button[data-page]'
  );

  if (navButton?.dataset.page === 'courses') {
    window.setTimeout(loadCoursesPage, 0);
  }

  if (event.target.closest('[data-courses-refresh]')) {
    loadCoursesPage();
  }
});

/*
 * Support direct page refresh when Courses
 * is already the active navigation item.
 */

if (isCoursesActive()) {
  await loadCoursesPage();
}
