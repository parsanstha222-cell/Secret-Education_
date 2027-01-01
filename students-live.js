
import { getSupabase } from './supabase.js';
import { getSession } from './auth.js';

const root = document.getElementById('view');

let loadRequest = 0;
let savingStudent = false;
let courseRequest = 0;

const number = (value) => Number(value || 0);

const escapeHtml = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[character]));

const formatNumber = (value) =>
  number(value).toLocaleString('en-IN');

function localToday() {
  const date = new Date();
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0')
  ].join('-');
}

function formatDate(value) {
  if (!value) return '—';

  const date = new Date(`${value}T00:00:00`);

  if (Number.isNaN(date.getTime())) return '—';

  return date.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
}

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

function isStudentsActive() {
  return document.querySelector(
    '#mainNav button.active'
  )?.dataset.page === 'students';
}

function isDashboardActive() {
  return document.querySelector(
    '#mainNav button.active'
  )?.dataset.page === 'dashboard';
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
      `Unable to identify your organization: ${error.message}`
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
      code,
      name,
      category,
      duration_months,
      default_fee,
      is_active
    `)
    .eq('organization_id', organizationId)
    .eq('is_active', true)
    .order('name', { ascending: true });

  if (error) {
    throw new Error(
      `Unable to load courses: ${error.message}`
    );
  }

  return data || [];
}

async function fetchStudents() {
  const client = await getAuthenticatedClient();
  const organizationId = await getOrganizationId(client);

  const { data, error } = await client
    .from('students')
    .select(`
      id,
      organization_id,
      student_code,
      full_name,
      phone,
      email,
      guardian_name,
      guardian_phone,
      address,
      admission_date,
      status,
      created_at
    `)
    .eq('organization_id', organizationId)
    .order('admission_date', {
      ascending: false
    })
    .order('created_at', {
      ascending: false
    });

  if (error) {
    throw new Error(
      `Unable to load students: ${error.message}`
    );
  }

  return data || [];
}

function studentStatus(status) {
  const value = String(status || 'unknown').toLowerCase();

  const labels = {
    active: 'Active',
    completed: 'Completed',
    withdrawn: 'Withdrawn',
    suspended: 'Suspended'
  };

  const classes = {
    active: 'active',
    completed: 'paid',
    withdrawn: 'overdue',
    suspended: 'pending'
  };

  return {
    label: labels[value] || 'Unknown',
    className: classes[value] || 'pending'
  };
}

function renderStudentRows(students) {
  return students.map((student) => {
    const status = studentStatus(student.status);

    const searchText = [
      student.full_name,
      student.student_code,
      student.phone,
      student.email,
      student.guardian_name,
      student.guardian_phone
    ].join(' ').toLowerCase();

    return `
      <tr data-search="${escapeHtml(searchText)}">
        <td>
          <div class="person">
            <div class="person-avatar">
              ${escapeHtml(
                String(student.full_name || 'S')
                  .trim()
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((part) => part[0] || '')
                  .join('')
                  .toUpperCase()
              )}
            </div>
            <div>
              <strong>${escapeHtml(student.full_name)}</strong>
              <small>${escapeHtml(student.email || 'No email')}</small>
            </div>
          </div>
        </td>

        <td><strong>${escapeHtml(student.student_code)}</strong></td>
        <td>${escapeHtml(student.phone || '—')}</td>
        <td>${escapeHtml(student.guardian_name || '—')}</td>
        <td>${formatDate(student.admission_date)}</td>

        <td>
          <span class="status ${status.className}">
            ${status.label}
          </span>
        </td>
      </tr>
    `;
  }).join('');
}

function renderStudentsPage(students) {
  const activeCount = students.filter(
    (student) =>
      String(student.status || '').toLowerCase() === 'active'
  ).length;

  const otherCount = students.length - activeCount;

  root.innerHTML = `
    <div class="page">
      <div class="page-head">
        <div>
          <div class="eyebrow">Secret Education / Students</div>
          <h2>Student Management</h2>
          <p>Student records loaded directly from Supabase.</p>
        </div>

        <div class="filter-row">
          <button class="btn btn-light"
            type="button"
            data-students-refresh>
            ↻ Refresh
          </button>

          <button class="btn btn-primary"
            type="button"
            onclick="openModal('student')">
            ＋ Add student
          </button>
        </div>
      </div>

      <div class="notice">
        Live student directory · Course enrolment and fee
        invoicing use the secured admit_student() database function.
      </div>

      <div class="grid section-stats">
        <div class="mini-stat">
          <small>Total students</small>
          <strong>${formatNumber(students.length)}</strong>
        </div>

        <div class="mini-stat">
          <small>Active students</small>
          <strong>${formatNumber(activeCount)}</strong>
        </div>

        <div class="mini-stat">
          <small>Other statuses</small>
          <strong>${formatNumber(otherCount)}</strong>
        </div>
      </div>

      <div class="toolbar">
        <div class="search">
          <input
            id="tableSearch"
            type="search"
            placeholder="Search student name, code or phone"
            oninput="filterTable()">
        </div>
      </div>

      <section class="panel table-panel">
        <div class="panel-head">
          <div>
            <div class="panel-title">Student Directory</div>
            <div class="panel-sub">
              Live records from the Supabase students table.
            </div>
          </div>
          <span class="panel-sub">${students.length} records</span>
        </div>

        ${
          students.length
            ? `
              <div class="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Student</th>
                      <th>Student Code</th>
                      <th>Phone</th>
                      <th>Guardian</th>
                      <th>Admission Date</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody id="tableBody">
                    ${renderStudentRows(students)}
                  </tbody>
                </table>
              </div>
            `
            : `
              <div class="empty-state">
                <div class="big">♙</div>
                <strong>No students found</strong>
                <p>Add your first student to begin managing student records.</p>
                <button class="btn btn-primary"
                  type="button"
                  onclick="openModal('student')">
                  ＋ Add first student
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
        Loading student records from Supabase...
      </div>
    </div>
  `;
}

function renderError(error) {
  root.innerHTML = `
    <div class="page">
      <div class="page-head">
        <div>
          <div class="eyebrow">Secret Education / Students</div>
          <h2>Student records unavailable</h2>
          <p>Unable to retrieve student records from Supabase.</p>
        </div>

        <button class="btn btn-primary"
          type="button"
          data-students-refresh>
          ↻ Try again
        </button>
      </div>

      <div class="notice" role="alert">
        ${escapeHtml(error?.message || 'Unexpected database error.')}
      </div>
    </div>
  `;
}

async function loadStudentsPage() {
  if (!isStudentsActive()) return;

  const request = ++loadRequest;
  renderLoading();

  try {
    const students = await fetchStudents();

    if (
      request !== loadRequest ||
      !isStudentsActive()
    ) {
      return;
    }

    renderStudentsPage(students);

  } catch (error) {
    console.error('Student loading error:', error);

    if (
      request === loadRequest &&
      isStudentsActive()
    ) {
      renderError(error);
    }
  }
}

async function configureStudentModal() {
  const form = document.getElementById('recordForm');
  if (!form) return;

  form.dataset.liveStudentForm = 'true';

  const studentCode = form.querySelector(
    'input[name="studentId"]'
  );

  const fullName = form.querySelector(
    'input[name="name"]'
  );

  const courseSelect = form.querySelector(
    '[name="courseId"]'
  );

  const feeInput = form.querySelector(
    '[name="fee"]'
  );

  const discountInput = form.querySelector(
    '[name="discount"]'
  );

  if (
    !studentCode ||
    !fullName ||
    !courseSelect ||
    !feeInput ||
    !discountInput
  ) {
    showMessage('The student form fields could not be initialized.');
    return;
  }

  studentCode.required = true;
  fullName.required = true;
  studentCode.placeholder = 'Enter student code';

  const codeLabel = studentCode
    .closest('.field')
    ?.querySelector('label');

  if (codeLabel) {
    codeLabel.textContent = 'Student ID / roll number *';
  }

  const hiddenFields = [
    'course',
    'category',
    'batch',
    'duration'
  ];

  hiddenFields.forEach((name) => {
    const control = form.querySelector(`[name="${name}"]`);
    if (!control) return;

    control.required = false;
    control.disabled = true;

    const field = control.closest('.field');
    if (field) field.hidden = true;
  });

  const courseField = courseSelect.closest('.field');
  const feeField = feeInput.closest('.field');
  const discountField = discountInput.closest('.field');

  if (courseField) courseField.hidden = false;
  if (feeField) feeField.hidden = false;
  if (discountField) discountField.hidden = false;

  courseSelect.disabled = true;
  courseSelect.required = true;
  feeInput.required = true;
  feeInput.min = '0';
  feeInput.step = '0.01';
  discountInput.min = '0';
  discountInput.step = '0.01';

  const courseLabel = courseField?.querySelector('label');
  if (courseLabel) {
    courseLabel.textContent = 'Course / Programme *';
  }

  const feeLabel = feeField?.querySelector('label');
  if (feeLabel) {
    feeLabel.textContent = 'Course Fee (NPR) *';
  }

  const discountLabel = discountField?.querySelector('label');
  if (discountLabel) {
    discountLabel.textContent = 'Discount (NPR)';
  }

  const request = ++courseRequest;

  courseSelect.innerHTML =
    '<option value="">Loading available courses...</option>';

  const modalBody = document.getElementById('modalBody');

  let notice = form.querySelector('[data-student-live-notice]');

  if (!notice) {
    notice = document.createElement('div');
    notice.dataset.studentLiveNotice = 'true';
    notice.className = 'notice';
    modalBody?.prepend(notice);
  }

  notice.textContent =
    'Select a course to create the student enrolment and fee invoice together.';

  try {
    const courses = await fetchCourses();

    if (
      request !== courseRequest ||
      !form.isConnected
    ) {
      return;
    }

    courseSelect.innerHTML = `
      <option value="">Select course</option>
      ${courses.map((course) => `
        <option
          value="${escapeHtml(course.id)}"
          data-fee="${number(course.default_fee)}">
          ${escapeHtml(course.name)} (${escapeHtml(course.code)})
        </option>
      `).join('')}
    `;

    courseSelect.disabled = false;

    courseSelect.onchange = () => {
      const selected =
        courseSelect.options[courseSelect.selectedIndex];

      if (selected?.value) {
        feeInput.value = selected.dataset.fee || '0';
      }
    };

    if (courses.length === 0) {
      notice.textContent =
        'No active courses are available. Create an active course before registering a student.';
      courseSelect.disabled = true;
    }

  } catch (error) {
    console.error('Course loading for student form:', error);

    if (request === courseRequest && form.isConnected) {
      courseSelect.innerHTML =
        '<option value="">Unable to load courses</option>';

      courseSelect.disabled = true;
      notice.textContent = error.message;
      showMessage(error.message);
    }
  }
}

const originalOpenModal = window.openModal;

if (typeof originalOpenModal === 'function') {
  window.openModal = function (type, ...args) {
    const result = originalOpenModal.call(this, type, ...args);

    const form = document.getElementById('recordForm');

    if (form) {
      form.dataset.liveStudentForm = 'false';
    }

    if (type === 'student') {
      configureStudentModal();
    }

    return result;
  };
}

async function saveStudent(form) {
  if (savingStudent) return;

  const formData = new FormData(form);

  const studentCode = String(
    formData.get('studentId') || ''
  ).trim();

  const fullName = String(
    formData.get('name') || ''
  ).trim();

  const courseId = String(
    formData.get('courseId') || ''
  ).trim();

  const fee = Number(
    formData.get('fee') || 0
  );

  const discount = Number(
    formData.get('discount') || 0
  );

  if (!studentCode || !fullName) {
    showMessage('Student code and full name are required.');
    return;
  }

  if (!courseId) {
    showMessage('Please select a course.');
    return;
  }

  if (!Number.isFinite(fee) || fee < 0) {
    showMessage('Enter a valid course fee.');
    return;
  }

  if (
    !Number.isFinite(discount) ||
    discount < 0 ||
    discount > fee
  ) {
    showMessage('Discount must be between zero and the course fee.');
    return;
  }

  const admissionDate =
    String(formData.get('admissionDate') || '').trim()
    || localToday();

  const submitButton = form.querySelector(
    'button[type="submit"]'
  );

  savingStudent = true;

  if (submitButton) {
    submitButton.disabled = true;
    submitButton.textContent = 'Saving...';
  }

  try {
    const client = await getAuthenticatedClient();

    const { data, error } = await client.rpc(
      'admit_student',
      {
        p_student_code: studentCode,
        p_full_name: fullName,
        p_phone:
          String(formData.get('phone') || '').trim() || null,
        p_email:
          String(formData.get('email') || '').trim() || null,
        p_guardian_name:
          String(formData.get('guardian') || '').trim() || null,
        p_guardian_phone:
          String(formData.get('guardianPhone') || '').trim() || null,
        p_address:
          String(formData.get('address') || '').trim() || null,
        p_admission_date: admissionDate,
        p_course_id: courseId,
        p_batch_id: null,
        p_session_id: null,
        p_course_fee: fee,
        p_discount: discount,
        p_due_date: null
      }
    );

    if (error) {
      throw new Error(error.message);
    }

    const result = Array.isArray(data) ? data[0] : data;

    if (!result?.student_id || !result?.invoice_id) {
      throw new Error(
        'Student registration did not return the expected student and invoice IDs.'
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

    showMessage(
      'Student enrolled and fee invoice successfully created.'
    );

    if (isStudentsActive()) {
      await loadStudentsPage();
    } else if (isDashboardActive()) {
      document.querySelector(
        '#mainNav button[data-page="dashboard"]'
      )?.click();
    }

  } catch (error) {
    console.error('Student registration error:', error);

    showMessage(
      `Student registration failed: ${error.message}`
    );

  } finally {
    savingStudent = false;

    if (submitButton?.isConnected) {
      submitButton.disabled = false;
      submitButton.textContent = 'Save record';
    }
  }
}

document.addEventListener(
  'submit',
  async (event) => {
    const form = event.target;

    if (
      form?.id !== 'recordForm' ||
      form.dataset.liveStudentForm !== 'true'
    ) {
      return;
    }

    event.preventDefault();
    event.stopImmediatePropagation();

    await saveStudent(form);
  },
  true
);

document.addEventListener('click', (event) => {
  const navButton = event.target.closest(
    '#mainNav button[data-page]'
  );

  if (navButton?.dataset.page === 'students') {
    window.setTimeout(loadStudentsPage, 0);
  }

  if (event.target.closest('[data-students-refresh]')) {
    loadStudentsPage();
  }
});

if (isStudentsActive()) {
  await loadStudentsPage();
}
