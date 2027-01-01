import { getSupabase } from './supabase.js';
import { getSession } from './auth.js';

const root = document.getElementById('view');

let loadingRequest = 0;
let savingRecord = false;
let cachedCourses = [];
let cachedBatches = [];

const number = (value) => Number(value || 0);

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
  }, 3500);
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
  const organizationId = await getOrganizationId(client);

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
    .order('name', { ascending: true });

  if (error) {
    throw new Error(
      `Unable to load courses: ${error.message}`
    );
  }

  return data || [];
}

async function fetchBatches() {
  const client = await getAuthenticatedClient();
  const organizationId = await getOrganizationId(client);

  const { data, error } = await client
    .from('batches')
    .select(`
      id,
      organization_id,
      course_id,
      name,
      starts_on,
      ends_on,
      schedule,
      status,
      created_at
    `)
    .eq('organization_id', organizationId)
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(
      `Unable to load batches: ${error.message}`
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
            ? `${number(course.duration_months)} months`
            : '—'
        }
      </td>

      <td>
        <strong>${formatMoney(course.default_fee)}</strong>
      </td>

      <td>
        <span class="status ${course.is_active ? 'active' : 'overdue'}">
          ${course.is_active ? 'Active' : 'Inactive'}
        </span>
      </td>

    </tr>
  `).join('');
}

function renderBatchRows(batches, courses) {
  if (!batches.length) {
    return '';
  }

  return batches.map((batch) => {
    const course = courses.find(
      (item) => item.id === batch.course_id
    );

    const status = String(batch.status || 'planned');
    const statusLabel =
      status.charAt(0).toUpperCase() + status.slice(1);

    return `
      <tr data-search="${escapeHtml(
        [
          batch.name,
          course?.name || '',
          course?.code || '',
          batch.schedule || '',
          status
        ].join(' ').toLowerCase()
      )}">

        <td>
          <strong>${escapeHtml(batch.name)}</strong>
        </td>

        <td>
          <strong>${escapeHtml(course?.name || 'Unknown course')}</strong>
          <small>${escapeHtml(course?.code || '')}</small>
        </td>

        <td>${escapeHtml(batch.starts_on || '—')}</td>

        <td>${escapeHtml(batch.ends_on || '—')}</td>

        <td>${escapeHtml(batch.schedule || '—')}</td>

        <td>
          <span class="status ${status === 'active' ? 'active' : 'overdue'}">
            ${escapeHtml(statusLabel)}
          </span>
        </td>

      </tr>
    `;
  }).join('');
}

function renderCoursesPage(courses, batches) {
  const activeCourses = courses.filter(
    (course) => course.is_active
  ).length;

  const activeBatches = batches.filter(
    (batch) => batch.status === 'active'
  ).length;

  root.innerHTML = `
    <div class="page">

      <div class="page-head">

        <div>
          <div class="eyebrow">
            Secret Education / Academic Management
          </div>

          <h2>Courses & Batches</h2>

          <p>
            Manage academic programmes and their batches
            directly from Supabase.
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
            class="btn btn-light"
            type="button"
            data-add-batch>
            ＋ Add batch
          </button>

          <button
            class="btn btn-primary"
            type="button"
            data-add-course>
            ＋ Add course
          </button>

        </div>

      </div>

      <div class="notice">
        Live academic catalogue · Courses and batches are
        stored in Supabase. New courses are created as Active.
        Batch records are linked to their selected course.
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
          <small>Total batches</small>
          <strong>${batches.length}</strong>
        </div>

        <div class="mini-stat">
          <small>Active batches</small>
          <strong>${activeBatches}</strong>
        </div>

      </div>

      <section class="panel table-panel">

        <div class="panel-head">

          <div>
            <div class="panel-title">
              Academic Course Catalogue
            </div>

            <div class="panel-sub">
              Course details, programme level and default fee.
            </div>
          </div>

          <span class="panel-sub">
            ${courses.length} records
          </span>

        </div>

        ${
          courses.length
            ? `
              <div class="toolbar">
                <div class="search">
                  <input
                    type="search"
                    placeholder="Search course code or name"
                    data-course-search>
                </div>
              </div>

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

                  <tbody id="courseTableBody">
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
                  data-add-course>
                  ＋ Add first course
                </button>
              </div>
            `
        }

      </section>

      <section class="panel table-panel" style="margin-top:20px">

        <div class="panel-head">

          <div>
            <div class="panel-title">
              Batch Register
            </div>

            <div class="panel-sub">
              Batches linked with their respective courses.
            </div>
          </div>

          <span class="panel-sub">
            ${batches.length} records
          </span>

        </div>

        ${
          batches.length
            ? `
              <div class="toolbar">
                <div class="search">
                  <input
                    type="search"
                    placeholder="Search batch or course"
                    data-batch-search>
                </div>
              </div>

              <div class="table-wrap">

                <table>

                  <thead>
                    <tr>
                      <th>Batch Name</th>
                      <th>Course</th>
                      <th>Start Date</th>
                      <th>End Date</th>
                      <th>Schedule</th>
                      <th>Status</th>
                    </tr>
                  </thead>

                  <tbody id="batchTableBody">
                    ${renderBatchRows(batches, courses)}
                  </tbody>

                </table>

              </div>
            `
            : `
              <div class="empty-state">
                <div class="big">▦</div>

                <strong>No batches created yet</strong>

                <p>
                  Create a batch under an active course.
                </p>

                <button
                  class="btn btn-primary"
                  type="button"
                  data-add-batch
                  ${activeCourses ? '' : 'disabled'}>
                  ＋ Add first batch
                </button>
              </div>
            `
        }

      </section>

      <div class="help" style="margin-top:14px">
        Course and batch editing/deletion are not enabled yet.
        This keeps existing academic records protected.
      </div>

    </div>
  `;

  root.querySelector('[data-course-search]')?.addEventListener(
    'input',
    (event) => filterRows(
      event.target.value,
      '#courseTableBody'
    )
  );

  root.querySelector('[data-batch-search]')?.addEventListener(
    'input',
    (event) => filterRows(
      event.target.value,
      '#batchTableBody'
    )
  );
}

function filterRows(search, tableSelector) {
  const query = String(search || '').trim().toLowerCase();

  root.querySelectorAll(`${tableSelector} tr`).forEach((row) => {
    const text = row.dataset.search || '';
    row.hidden = !text.includes(query);
  });
}

function renderLoading() {
  root.innerHTML = `
    <div class="page">
      <div class="notice">
        Loading courses and batches from Supabase...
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
            Secret Education / Academic Management
          </div>

          <h2>Academic records unavailable</h2>

          <p>
            Unable to load course and batch records.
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
  if (!root || !isCoursesActive()) return;

  const request = ++loadingRequest;

  renderLoading();

  try {
    const [courses, batches] = await Promise.all([
      fetchCourses(),
      fetchBatches()
    ]);

    if (
      request !== loadingRequest ||
      !isCoursesActive()
    ) {
      return;
    }

    cachedCourses = courses;
    cachedBatches = batches;

    renderCoursesPage(courses, batches);

  } catch (error) {
    console.error('Academic loading error:', error);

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
  const modalBody = document.getElementById('modalBody');

  if (!form || !modalBody) {
    throw new Error('Course form modal could not be opened.');
  }

  form.dataset.liveCourseType = 'course';

  const modalTitle = document.getElementById('modalTitle');

  if (modalTitle) {
    modalTitle.textContent = 'Add Course';
  }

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
          value="0"
          required>
      </div>

      <div class="field full">
        <label>Description</label>
        <textarea
          name="liveCourseDescription"
          rows="3"
          placeholder="Course details and information"></textarea>
      </div>

    </div>

    <div class="notice" style="margin-top:15px">
      New courses are automatically created as Active.
      Course code must be unique within your organization.
    </div>

    <p class="help">
      All financial amounts are in NPR.
    </p>
  `;
}

function configureBatchModal() {
  const form = document.getElementById('recordForm');
  const modalBody = document.getElementById('modalBody');

  if (!form || !modalBody) {
    throw new Error('Batch form modal could not be opened.');
  }

  form.dataset.liveCourseType = 'batch';

  const modalTitle = document.getElementById('modalTitle');

  if (modalTitle) {
    modalTitle.textContent = 'Add Batch';
  }

  const activeCourses = cachedCourses.filter(
    (course) => course.is_active
  );

  if (!activeCourses.length) {
    modalBody.innerHTML = `
      <div class="notice" role="alert">
        No active courses are available.
        Create an active course before adding a batch.
      </div>
    `;
    return;
  }

  modalBody.innerHTML = `
    <div class="form-grid">

      <div class="field full">
        <label>Course *</label>
        <select name="liveBatchCourse" required>
          <option value="">Select course</option>

          ${activeCourses.map((course) => `
            <option value="${escapeHtml(course.id)}">
              ${escapeHtml(course.code)} — ${escapeHtml(course.name)}
            </option>
          `).join('')}

        </select>
      </div>

      <div class="field full">
        <label>Batch Name *</label>
        <input
          name="liveBatchName"
          type="text"
          maxlength="150"
          placeholder="Example: Morning Batch 2027"
          required>
      </div>

      <div class="field">
        <label>Start Date</label>
        <input
          name="liveBatchStart"
          type="date">
      </div>

      <div class="field">
        <label>End Date</label>
        <input
          name="liveBatchEnd"
          type="date">
      </div>

      <div class="field full">
        <label>Schedule</label>
        <textarea
          name="liveBatchSchedule"
          rows="2"
          maxlength="500"
          placeholder="Example: Sunday to Friday, 6:00 AM – 8:00 AM"></textarea>
      </div>

      <div class="field full">
        <label>Status *</label>
        <select name="liveBatchStatus" required>
          <option value="planned">Planned</option>
          <option value="active">Active</option>
          <option value="completed">Completed</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </div>

    </div>

    <div class="notice" style="margin-top:15px">
      Every batch is linked to one active course.
      A course can have multiple batches.
    </div>

    <p class="help">
      Batch name must be unique within the selected course.
    </p>
  `;
}

/*
 * Preserve the existing modal system.
 * Only Course and Batch forms are replaced here.
 */

const previousOpenModal = window.openModal;

if (typeof previousOpenModal === 'function') {
  window.openModal = function (type, ...args) {
    const modalType = type === 'batch' ? 'course' : type;

    const result = previousOpenModal.call(
      this,
      modalType,
      ...args
    );

    const form = document.getElementById('recordForm');

    if (form) {
      form.dataset.liveCourseType = '';
    }

    if (type === 'course') {
      configureCourseModal();
    }

    if (type === 'batch') {
      configureBatchModal();
    }

    return result;
  };
}

async function saveCourse(form) {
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
    throw new Error(
      'Course code and course name are required.'
    );
  }

  const duration = durationText
    ? Number(durationText)
    : null;

  const fee = Number(feeText || 0);

  if (
    duration !== null &&
    (!Number.isInteger(duration) || duration <= 0)
  ) {
    throw new Error(
      'Duration must be a positive whole number of months.'
    );
  }

  if (!Number.isFinite(fee) || fee < 0) {
    throw new Error(
      'Enter a valid non-negative course fee.'
    );
  }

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

  return courseId;
}

async function saveBatch(form) {
  const data = new FormData(form);

  const courseId = String(
    data.get('liveBatchCourse') || ''
  ).trim();

  const name = String(
    data.get('liveBatchName') || ''
  ).trim();

  const startsOn = String(
    data.get('liveBatchStart') || ''
  ).trim();

  const endsOn = String(
    data.get('liveBatchEnd') || ''
  ).trim();

  const schedule = String(
    data.get('liveBatchSchedule') || ''
  ).trim();

  const status = String(
    data.get('liveBatchStatus') || 'planned'
  ).trim();

  if (!courseId) {
    throw new Error('Please select an active course.');
  }

  if (!name) {
    throw new Error('Batch name is required.');
  }

  if (startsOn && endsOn && endsOn < startsOn) {
    throw new Error(
      'End date cannot be before start date.'
    );
  }

  const client = await getAuthenticatedClient();

  const { data: batchId, error } = await client.rpc(
    'create_course_batch',
    {
      p_course_id: courseId,
      p_name: name,
      p_starts_on: startsOn || null,
      p_ends_on: endsOn || null,
      p_schedule: schedule || null,
      p_status: status
    }
  );

  if (error) {
    throw new Error(error.message);
  }

  if (!batchId) {
    throw new Error(
      'Batch creation returned no batch ID.'
    );
  }

  return batchId;
}

function closeRecordModal() {
  if (typeof window.closeModal === 'function') {
    window.closeModal();
    return;
  }

  document.getElementById(
    'modalBackdrop'
  )?.classList.remove('show');
}

async function handleRecordSubmit(event) {
  const form = event.target;

  if (
    form?.id !== 'recordForm' ||
    !['course', 'batch'].includes(form.dataset.liveCourseType)
  ) {
    return;
  }

  event.preventDefault();
  event.stopImmediatePropagation();

  if (savingRecord) return;

  const type = form.dataset.liveCourseType;
  const submitButton = form.querySelector(
    'button[type="submit"]'
  );

  savingRecord = true;

  if (submitButton) {
    submitButton.disabled = true;
    submitButton.textContent = 'Saving...';
  }

  try {
    if (type === 'course') {
      await saveCourse(form);
      closeRecordModal();

      showMessage(
        'Course successfully created in Supabase.'
      );
    } else {
      await saveBatch(form);
      closeRecordModal();

      showMessage(
        'Batch successfully created in Supabase.'
      );
    }

    if (isCoursesActive()) {
      await loadCoursesPage();
    }

  } catch (error) {
    console.error(`${type} creation error:`, error);

    showMessage(
      `${type === 'course' ? 'Course' : 'Batch'} creation failed: ${error.message}`
    );

  } finally {
    savingRecord = false;

    if (submitButton?.isConnected) {
      submitButton.disabled = false;
      submitButton.textContent = 'Save record';
    }
  }
}

/*
 * Capture Course and Batch submissions before
 * the old Local Storage submit handler can process them.
 */

document.addEventListener(
  'submit',
  handleRecordSubmit,
  true
);

/*
 * Navigation, modal buttons and refresh controls.
 */

document.addEventListener('click', (event) => {
  const addCourseButton = event.target.closest(
    '[data-add-course]'
  );

  if (addCourseButton) {
    event.preventDefault();

    if (typeof window.openModal === 'function') {
      window.openModal('course');
    } else {
      showMessage('Course modal is unavailable.');
    }

    return;
  }

  const addBatchButton = event.target.closest(
    '[data-add-batch]'
  );

  if (addBatchButton) {
    event.preventDefault();

    if (!cachedCourses.some((course) => course.is_active)) {
      showMessage(
        'Create an active course before adding a batch.'
      );
      return;
    }

    if (typeof window.openModal === 'function') {
      window.openModal('batch');
    } else {
      showMessage('Batch modal is unavailable.');
    }

    return;
  }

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
