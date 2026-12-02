
(() => {
  const db = window.gusSupabase;
  const $ = id => document.getElementById(id);

  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({
    '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
  }[c]));

  const notice = (message, error=false) => {
    const n = $('notice');
    if (!n) return;
    n.textContent = message;
    n.className = 'notice show' + (error ? ' error' : '');
    window.scrollTo({top:0, behavior:'smooth'});
  };

  let courses = [], lessons = [], packages = [];

  async function guard() {
    if (!db) {
      document.body.innerHTML = 'Supabase configuration is missing.';
      return false;
    }

    const {data, error} = await db.auth.getUser();

    if (error || !data.user) {
      location.replace('admin-login.html');
      return false;
    }

    const {data: allowed, error: checkError} =
      await db.rpc('is_gus_admin');

    if (checkError || allowed !== true) {
      await db.auth.signOut();
      alert('This account is not authorized as a GROW UP SKILL admin.');
location.replace('admin-login.html');
      return false;
    }

    return true;
  }

  function showTab(name) {
    document.querySelectorAll('.panel').forEach(x =>
      x.classList.toggle('active', x.id === 'tab-' + name)
    );

    document.querySelectorAll('.nav-link').forEach(x =>
      x.classList.toggle('active', x.dataset.tab === name)
    );

    const title =
      document.querySelector(`[data-tab="${name}"] span`)?.textContent ||
      ({
        overview:'Overview',
        courses:'Courses',
        lessons:'Lessons',
        packages:'Packages',
        students:'Students',
        settings:'Website Settings',
        purchases:'Purchase Requests',
        homepage:'Homepage Editor'
      }[name]);

    $('pageTitle').textContent = title;

    if (name === 'courses') loadCourses();
    if (name === 'lessons') loadLessons();

    if (name === 'packages') {
      loadPackages();
      loadAssignmentPackages();
    }

    if (name === 'students') loadStudents();
    if (name === 'settings') loadSettings();
    if (name === 'purchases') loadPurchaseRequests();

    $('sidebar').classList.remove('open');
  }

  document.querySelectorAll('[data-tab]').forEach(b =>
    b.addEventListener('click', () => showTab(b.dataset.tab))
  );

  document.querySelectorAll('[data-go]').forEach(b =>
    b.addEventListener('click', () => showTab(b.dataset.go))
  );

  $('menuBtn').addEventListener('click', () =>
    $('sidebar').classList.toggle('open')
  );

  $('year').textContent = new Date().getFullYear();

  async function count(table, filters=[]) {
    let q = db.from(table).select('*', {count:'exact', head:true});
    filters.forEach(([k,v]) => q = q.eq(k,v));
    const r = await q;
    if (r.error) throw r.error;
    return r.count || 0;
  }

  async function loadOverview() {
    try {
      const [s,c,l,e] = await Promise.all([
        count('profiles'),
        count('courses', [['is_published',true]]),
        count('lessons'),
        count('enrollments', [['status','active']])
      ]);

      $('statStudents').textContent = s;
      $('statCourses').textContent = c;
      $('statLessons').textContent = l;
      $('statEnrollments').textContent = e;
    } catch(err) {
      notice('Overview load error: ' + err.message, true);
    }
  }

  // COURSES

  async function loadCourses() {
    const body = $('courseRows');
    body.innerHTML = '<tr><td colspan="5">Loading…</td></tr>';

    const {data,error} = await db
      .from('courses')
      .select('id,title,slug,category,access_type,price,is_published,description,thumbnail_url')
      .order('created_at', {ascending:false});

    if (error) {
      body.innerHTML = `<tr><td colspan="5" class="danger">${esc(error.message)}</td></tr>`;
      return;
    }

    courses = data || [];

    $('lessonCourse').innerHTML =
      '<option value="">Select course</option>' +
      courses.map(c =>
        `<option value="${esc(c.id)}">${esc(c.title)}</option>`
      ).join('');

    body.innerHTML = courses.length
      ? courses.map(c => `
        <tr>
          <td><b>${esc(c.title)}</b><br><small>${esc(c.slug)}</small></td>
          <td>${esc(c.category || '—')}</td>
          <td>${esc(c.access_type || 'free')}${c.price == null ? '' : ' · ₹' + esc(c.price)}</td>
          <td class="${c.is_published ? 'status' : 'muted'}">${c.is_published ? 'Published' : 'Draft'}</td>
          <td>
            <button class="small-btn" data-edit-course="${esc(c.id)}">Edit</button>
            <button class="small-btn danger" data-delete-course="${esc(c.id)}">Delete</button>
          </td>
        </tr>
      `).join('')
      : '<tr><td colspan="5" class="empty">No courses yet. Add your first real course.</td></tr>';
  }

  $('newCourseBtn').onclick = () => {
    $('courseForm').reset();
    $('courseId').value = '';
    $('courseFormTitle').textContent = 'Add Course';
    $('courseForm').classList.remove('hidden');
  };

  $('cancelCourse').onclick = () =>
    $('courseForm').classList.add('hidden');

  $('courseForm').onsubmit = async e => {
    e.preventDefault();

    const id = $('courseId').value;

    const payload = {
      title: $('courseTitle').value.trim(),
      slug: $('courseSlug').value.trim(),
      category: $('courseCategory').value.trim() || null,
      access_type: $('courseAccess').value,
      price: $('coursePrice').value === '' ? null : Number($('coursePrice').value),
      thumbnail_url: $('courseThumb').value.trim() || null,
      description: $('courseDescription').value.trim() || null,
      is_published: $('coursePublished').checked
    };

    if (payload.access_type === 'free') payload.price = null;

    const q = id
      ? db.from('courses').update(payload).eq('id',id)
      : db.from('courses').insert(payload);

    const {error} = await q;

    if (error) {
      notice('Course save failed: ' + error.message, true);
      return;
    }

    $('courseForm').classList.add('hidden');
    notice('Course saved.');
    loadCourses();
    loadOverview();
  };

  $('courseRows').onclick = async e => {
    const edit = e.target.closest('[data-edit-course]')?.dataset.editCourse;
    const del = e.target.closest('[data-delete-course]')?.dataset.deleteCourse;

    if (edit) {
      const c = courses.find(x => x.id === edit);
      if (!c) return;

      $('courseId').value = c.id;
      $('courseTitle').value = c.title || '';
      $('courseSlug').value = c.slug || '';
      $('courseCategory').value = c.category || '';
      $('courseAccess').value = c.access_type || 'free';
      $('coursePrice').value = c.price ?? '';
      $('courseThumb').value = c.thumbnail_url || '';
      $('courseDescription').value = c.description || '';
      $('coursePublished').checked = !!c.is_published;
      $('courseFormTitle').textContent = 'Edit Course';
      $('courseForm').classList.remove('hidden');

      window.scrollTo({top:0,behavior:'smooth'});
    }

    if (del && confirm('Delete this course? Related records may prevent deletion.')) {
      const {error} = await db.from('courses').delete().eq('id',del);

      if (error) notice('Delete failed: ' + error.message, true);
      else {
        notice('Course deleted.');
        loadCourses();
        loadOverview();
      }
    }
  };

  // LESSONS

  async function loadLessons() {
    await loadCourses();

    const body = $('lessonRows');
    body.innerHTML = '<tr><td colspan="5">Loading…</td></tr>';

    const {data,error} = await db
      .from('lessons')
      .select('id,course_id,title,description,content_url,sort_order,is_published,course:courses(title)')
      .order('sort_order');

    if (error) {
      body.innerHTML = `<tr><td colspan="5" class="danger">${esc(error.message)}</td></tr>`;
      return;
    }

    lessons = data || [];

    body.innerHTML = lessons.length
      ? lessons.map(l => `
        <tr>
          <td>${esc(l.title)}</td>
          <td>${esc(l.course?.title || '—')}</td>
          <td>${esc(l.sort_order)}</td>
          <td class="${l.is_published ? 'status' : 'muted'}">${l.is_published ? 'Published' : 'Draft'}</td>
          <td>
            <button class="small-btn" data-edit-lesson="${esc(l.id)}">Edit</button>
            <button class="small-btn danger" data-delete-lesson="${esc(l.id)}">Delete</button>
          </td>
        </tr>
      `).join('')
      : '<tr><td colspan="5" class="empty">No lessons yet.</td></tr>';
  }

  $('newLessonBtn').onclick = () => {
    $('lessonForm').reset();
    $('lessonId').value = '';
    $('lessonOrder').value = '1';
    $('lessonFormTitle').textContent = 'Add Lesson';
    $('lessonForm').classList.remove('hidden');
  };

  $('cancelLesson').onclick = () =>
    $('lessonForm').classList.add('hidden');

  $('lessonForm').onsubmit = async e => {
    e.preventDefault();

    const id = $('lessonId').value;

    const payload = {
      course_id: $('lessonCourse').value,
      title: $('lessonTitle').value.trim(),
      description: $('lessonDescription').value.trim() || null,
      content_url: $('lessonUrl').value.trim() || null,
      sort_order: Number($('lessonOrder').value) || 0,
      is_published: $('lessonPublished').checked
    };

    const q = id
      ? db.from('lessons').update(payload).eq('id',id)
      : db.from('lessons').insert(payload);

    const {error} = await q;

    if (error) {
      notice('Lesson save failed: ' + error.message, true);
      return;
    }

    $('lessonForm').classList.add('hidden');
    notice('Lesson saved.');
    loadLessons();
    loadOverview();
  };

  $('lessonRows').onclick = async e => {
    const edit = e.target.closest('[data-edit-lesson]')?.dataset.editLesson;
    const del = e.target.closest('[data-delete-lesson]')?.dataset.deleteLesson;

    if (edit) {
      const l = lessons.find(x => x.id === edit);
      if (!l) return;

      $('lessonId').value = l.id;
      $('lessonCourse').value = l.course_id;
      $('lessonTitle').value = l.title || '';
      $('lessonOrder').value = l.sort_order ?? 0;
      $('lessonUrl').value = l.content_url || '';
      $('lessonDescription').value = l.description || '';
      $('lessonPublished').checked = !!l.is_published;
      $('lessonFormTitle').textContent = 'Edit Lesson';
      $('lessonForm').classList.remove('hidden');

      window.scrollTo({top:0,behavior:'smooth'});
    }

    if (del && confirm('Delete this lesson?')) {
      const {error} = await db.from('lessons').delete().eq('id',del);

      if (error) notice('Delete failed: ' + error.message, true);
      else {
        notice('Lesson deleted.');
        loadLessons();
        loadOverview();
      }
    }
  };

  // PACKAGES

  async function loadPackages() {
    const body = $('packageRows');
    body.innerHTML = '<tr><td colspan="5">Loading…</td></tr>';

    const {data,error} = await db
      .from('gus_packages')
      .select('id,name,display_name,price,is_active')
      .order('created_at');

    if (error) {
      body.innerHTML = `<tr><td colspan="5" class="danger">${esc(error.message)}</td></tr>`;
      return;
    }

    packages = data || [];

    body.innerHTML = packages.map(p => `
      <tr>
        <td><b>${esc(p.name)}</b></td>
        <td><input aria-label="Display name" id="pkg-name-${esc(p.id)}" value="${esc(p.display_name || p.name)}"></td>
        <td><input aria-label="Price" id="pkg-price-${esc(p.id)}" type="number" min="0" step=".01" value="${p.price ?? ''}" placeholder="Not set"></td>
        <td><input aria-label="Visible" id="pkg-active-${esc(p.id)}" type="checkbox" ${p.is_active ? 'checked' : ''}></td>
        <td><button class="small-btn" data-save-package="${esc(p.id)}">Save</button></td>
      </tr>
    `).join('') || '<tr><td colspan="5">No packages found. Run package setup SQL.</td></tr>';
  }

  $('packageRows').onclick = async e => {
    const id = e.target.closest('[data-save-package]')?.dataset.savePackage;
    if (!id) return;

    const price = $('pkg-price-' + id).value;

    const payload = {
      display_name: $('pkg-name-' + id).value.trim(),
      price: price === '' ? null : Number(price),
      is_active: $('pkg-active-' + id).checked
    };

    if (payload.price !== null &&
        (!Number.isFinite(payload.price) || payload.price < 0)) {
      notice('Enter a valid non-negative price.', true);
      return;
    }

    const {error} = await db.from('gus_packages').update(payload).eq('id',id);

    if (error) notice('Package update failed: ' + error.message, true);
    else notice('Package updated.');
  };

  // PACKAGE COURSE ASSIGNMENTS

  let assignmentCourses = [], assignedCourseIds = new Set();

  function assignmentMessage(message,isError=false) {
    const el = $('assignmentStatus');
    if (!el) return;
    el.textContent = message;
    el.classList.toggle('error',isError);
  }

  async function loadAssignmentPackages() {
    const select = $('assignmentPackage');
    if (!select) return;

    select.innerHTML = '<option value="">Loading packages…</option>';

    const {data,error} = await db
      .from('gus_packages')
      .select('id,name,display_name')
      .order('created_at');

    if (error) {
      select.innerHTML = '<option value="">Could not load packages</option>';
      assignmentMessage('Package load failed: ' + error.message,true);
      return;
    }

    const previous = select.value;

    select.innerHTML =
      '<option value="">Select a package</option>' +
      (data || []).map(p =>
        `<option value="${esc(p.id)}">${esc(p.display_name || p.name)}</option>`
      ).join('');

    if (previous && (data || []).some(p => p.id === previous)) {
      select.value = previous;
    }

    if (select.value) await loadPackageAssignments();
  }

  async function loadPackageAssignments() {
    const packageId = $('assignmentPackage').value;
    const list = $('assignmentCourses');
    const save = $('saveAssignments');

    if (!packageId) {
      list.innerHTML = '<p class="muted">Select a package to see available courses.</p>';
      save.disabled = true;
      assignmentMessage('Select a package to load its courses.');
      return;
    }

    list.innerHTML = '<p class="muted">Loading courses…</p>';
    save.disabled = true;

    const [courseResult,mapResult] = await Promise.all([
      db.from('courses').select('id,title,category,is_published').order('title'),
      db.from('gus_package_courses').select('course_id').eq('package_id',packageId)
    ]);

    if (courseResult.error || mapResult.error) {
      const err = courseResult.error || mapResult.error;
      list.innerHTML = '<p class="danger">Could not load assignment data.</p>';
      assignmentMessage('Load failed: ' + err.message,true);
      return;
    }

    assignmentCourses = courseResult.data || [];
    assignedCourseIds = new Set((mapResult.data || []).map(x => x.course_id));

    list.innerHTML = assignmentCourses.length
      ? assignmentCourses.map(c => `
        <label class="assignment-course">
          <input type="checkbox" data-assignment-course="${esc(c.id)}" ${assignedCourseIds.has(c.id) ? 'checked' : ''}>
          <span>
            <b>${esc(c.title)}</b>
            <small>${esc(c.category || 'Uncategorized')} · ${c.is_published ? 'Published' : 'Draft'}</small>
          </span>
        </label>
      `).join('')
      : '<p class="muted">No courses found. Add courses in Course Manager first.</p>';

    save.disabled = false;
    assignmentMessage(`${assignedCourseIds.size} course(s) currently assigned. Select or clear courses, then save.`);
  }

  $('assignmentPackage').addEventListener('change',loadPackageAssignments);
  $('reloadAssignments').addEventListener('click',loadPackageAssignments);

  $('saveAssignments').addEventListener('click',async () => {
    const packageId = $('assignmentPackage').value;

    if (!packageId) {
      assignmentMessage('Please select a package.',true);
      return;
    }

    const selected = new Set(
      [...document.querySelectorAll('[data-assignment-course]:checked')]
        .map(x => x.dataset.assignmentCourse)
    );

    const toAdd = [...selected].filter(id => !assignedCourseIds.has(id));
    const toRemove = [...assignedCourseIds].filter(id => !selected.has(id));

    const save = $('saveAssignments');
    save.disabled = true;
    assignmentMessage('Saving assignments…');

    if (toAdd.length) {
      const {error} = await db
        .from('gus_package_courses')
        .upsert(
          toAdd.map(course_id => ({package_id:packageId,course_id})),
          {onConflict:'package_id,course_id'}
        );

      if (error) {
        save.disabled = false;
        assignmentMessage('Could not add courses: ' + error.message,true);
        return;
      }
    }

    if (toRemove.length) {
      const {error} = await db
        .from('gus_package_courses')
        .delete()
        .eq('package_id',packageId)
        .in('course_id',toRemove);

      if (error) {
        save.disabled = false;
        assignmentMessage('Courses were added, but removing selected courses failed: ' + error.message,true);
        await loadPackageAssignments();
        return;
      }
    }

    await loadPackageAssignments();
    notice('Package course assignments saved.');
  });

  // PURCHASE REQUEST MANAGER

  let purchaseRows = [];

  async function loadPurchaseRequests() {
    const body = $('purchaseRows');
    if (!body) return;

    body.innerHTML = '<tr><td colspan="8">Loading purchase requests...</td></tr>';

    const {data,error} = await db
      .from('gus_purchase_requests')
      .select(`
        id,
        user_id,
        package_id,
        amount,
        status,
        payment_status,
        transaction_reference,
        created_at,
        gus_packages (
          name,
          display_name
        )
      `)
      .order('created_at',{ascending:false});

    if (error) {
      body.innerHTML = `<tr><td colspan="8" class="danger">${esc(error.message)}</td></tr>`;
      return;
    }

    purchaseRows = data || [];

    if (!purchaseRows.length) {
      body.innerHTML = '<tr><td colspan="8">No purchase requests found.</td></tr>';
      return;
    }

    body.innerHTML = purchaseRows.map(r => {
      const packageName =
        r.gus_packages?.display_name ||
        r.gus_packages?.name ||
        'Package';

      const date = r.created_at
        ? new Date(r.created_at).toLocaleString()
        : '—';

      const statusClass =
        r.status === 'approved' ? 'status' :
        r.status === 'rejected' ? 'danger' : 'muted';

      const paymentStatus = r.payment_status || 'unpaid';

      const actions = r.status === 'pending'
        ? `
          ${paymentStatus === 'submitted'
            ? `<button class="small-btn" data-verify-purchase="${esc(r.id)}">Verify Payment</button>`
            : ''}
          ${paymentStatus === 'verified'
            ? `<button class="small-btn" data-approve-purchase="${esc(r.id)}">Approve & Activate</button>`
            : ''}
          <button class="small-btn danger" data-reject-purchase="${esc(r.id)}">Reject</button>
        `
        : '—';

      return `
        <tr>
          <td><code>${esc(r.user_id)}</code></td>
          <td>${esc(packageName)}</td>
          <td>₹${esc(r.amount)}</td>
          <td><code>${esc(r.transaction_reference || '—')}</code></td>
          <td>${esc(date)}</td>
          <td class="${statusClass}">${esc(r.status)}</td>
          <td>${esc(paymentStatus)}</td>
          <td>${actions}</td>
        </tr>
      `;
    }).join('');
  }

  async function verifyPurchaseRequest(requestId) {
    const request = purchaseRows.find(r => r.id === requestId);

    if (!request ||
        request.status !== 'pending' ||
        request.payment_status !== 'submitted') {
      notice('This request is not ready for payment verification.',true);
      await loadPurchaseRequests();
      return;
    }

    const reference = String(request.transaction_reference || '').trim();

    if (reference.length < 6) {
      notice('Submitted transaction reference is missing or invalid.',true);
      return;
    }

    const confirmed = confirm(
      'Only continue after an authorized adult has independently confirmed that the exact amount was received in the authorized payment account and the transaction reference matches. Has this payment been verified?'
    );

    if (!confirmed) return;

    const {error} = await db.rpc('verify_gus_payment', {
      p_request_id: requestId
    });

    if (error) {
      notice('Payment verification failed: ' + error.message,true);
      return;
    }

    notice('Payment marked verified. You can now approve and activate the package.');
    await loadPurchaseRequests();
  }

  async function approvePurchaseRequest(requestId) {
    const request = purchaseRows.find(r => r.id === requestId);

    if (!request ||
        request.status !== 'pending' ||
        request.payment_status !== 'verified') {
      notice('Only a pending request with verified payment can be approved.',true);
      await loadPurchaseRequests();
      return;
    }

    if (!confirm('Payment is marked verified. Continue to activate this package?')) {
      return;
    }

    const today = new Date().toLocaleDateString('en-CA');

    const startDate = prompt(
      'Package access start date (YYYY-MM-DD):',
      today
    );

    if (!startDate) return;

    const endDate = prompt(
      'Package access end date (YYYY-MM-DD). Leave blank for no fixed end date:',
      ''
    );

    if (endDate === null) return;

    if (endDate && endDate < startDate) {
      notice('End date cannot be earlier than start date.',true);
      return;
    }

    const paymentReference = prompt(
      'Confirm the independently verified transaction reference:',
      request.transaction_reference || ''
    );

    if (!paymentReference || !paymentReference.trim()) {
      notice('Verified payment reference is required.',true);
      return;
    }

    const startTimestamp =
      new Date(startDate + 'T00:00:00').toISOString();

    const endTimestamp = endDate
      ? new Date(endDate + 'T23:59:59').toISOString()
      : null;

    const {error} = await db.rpc('approve_gus_purchase_request', {
      p_request_id: requestId,
      p_starts_at: startTimestamp,
      p_ends_at: endTimestamp,
      p_payment_reference: paymentReference.trim()
    });

    if (error) {
      notice('Approval failed: ' + error.message,true);
      return;
    }

    notice('Purchase request approved and package access assigned.');
    await loadPurchaseRequests();
    await loadStudents();
    await loadOverview();
  }

  async function rejectPurchaseRequest(requestId) {
    const request = purchaseRows.find(r => r.id === requestId);

    if (!request || request.status !== 'pending') {
      notice('This request is no longer pending.',true);
      await loadPurchaseRequests();
      return;
    }

    if (!confirm('Are you sure you want to reject this purchase request?')) {
      return;
    }

    const {data:userData,error:userError} = await db.auth.getUser();

    if (userError || !userData.user) {
      notice('Could not verify admin session.',true);
      return;
    }

    const {error} = await db
      .from('gus_purchase_requests')
      .update({
        status:'rejected',
        reviewed_at:new Date().toISOString(),
        reviewed_by:userData.user.id
      })
      .eq('id',requestId)
      .eq('status','pending');

    if (error) {
      notice('Rejection failed: ' + error.message,true);
      return;
    }

    notice('Purchase request rejected.');
    await loadPurchaseRequests();
  }

  const purchaseTable = $('purchaseRows');

  if (purchaseTable) {
    purchaseTable.addEventListener('click',async e => {
      const verifyId = e.target.closest('[data-verify-purchase]')?.dataset.verifyPurchase;
      const approveId = e.target.closest('[data-approve-purchase]')?.dataset.approvePurchase;
      const rejectId = e.target.closest('[data-reject-purchase]')?.dataset.rejectPurchase;

      if (verifyId) await verifyPurchaseRequest(verifyId);
      if (approveId) await approvePurchaseRequest(approveId);
      if (rejectId) await rejectPurchaseRequest(rejectId);
    });
  }

  if ($('refreshPurchases')) {
    $('refreshPurchases').addEventListener('click',loadPurchaseRequests);
  }

  // STUDENTS

  let studentRows = [];

  async function loadStudents() {
    const body = $('studentRows');
    body.innerHTML = '<tr><td colspan="4">Loading…</td></tr>';

    const [studentResult,packageResult] = await Promise.all([
      db.from('profiles')
        .select('id,full_name,created_at')
        .order('created_at',{ascending:false})
        .limit(200),

      db.from('gus_packages')
        .select('id,name,display_name,is_active')
        .eq('is_active',true)
        .order('created_at')
    ]);

    if (studentResult.error) {
      body.innerHTML = `<tr><td colspan="4" class="danger">${esc(studentResult.error.message)}</td></tr>`;
      return;
    }

    if (packageResult.error) {
      notice('Could not load packages for student assignment: ' + packageResult.error.message,true);
    }

    studentRows = studentResult.data || [];
    const activePackages = packageResult.data || [];

    $('studentPackageSelect').innerHTML =
      '<option value="">Select package</option>' +
      activePackages.map(p =>
        `<option value="${esc(p.id)}">${esc(p.display_name || p.name)}</option>`
      ).join('');

    body.innerHTML = studentRows.length
      ? studentRows.map(s => `
        <tr>
          <td>${esc(s.full_name || 'Student')}</td>
          <td><code>${esc(s.id)}</code></td>
          <td>${s.created_at ? new Date(s.created_at).toLocaleDateString() : '—'}</td>
          <td><button class="small-btn" type="button" data-assign-student="${esc(s.id)}">Assign Package</button></td>
        </tr>
      `).join('')
      : '<tr><td colspan="4">No student profiles found.</td></tr>';
  }

  $('studentRows').addEventListener('click',e => {
    const id = e.target.closest('[data-assign-student]')?.dataset.assignStudent;
    if (!id) return;

    const student = studentRows.find(x => x.id === id);
    if (!student) return;

    $('studentPackageForm').reset();
    $('assignStudentId').value = id;
    $('assignStudentTitle').textContent = 'Assign Package';

    $('assignStudentInfo').textContent =
      `Student: ${student.full_name || 'Student'} · Account ID: ${student.id}`;

    $('studentPackageStart').value = new Date().toISOString().slice(0,10);
    $('studentPackageEnd').value = '';
    $('studentPackageStatus').value = 'active';

    $('studentPackageForm').classList.remove('hidden');
    $('studentPackageForm').scrollIntoView({behavior:'smooth',block:'center'});
  });

  $('cancelStudentPackage').onclick = () =>
    $('studentPackageForm').classList.add('hidden');

  $('studentPackageForm').onsubmit = async e => {
    e.preventDefault();

    const userId = $('assignStudentId').value;
    const packageId = $('studentPackageSelect').value;
    const startValue = $('studentPackageStart').value;
    const endValue = $('studentPackageEnd').value;

    if (!userId || !packageId || !startValue) {
      notice('Select a student, package and start date.',true);
      return;
    }

    if (endValue && endValue < startValue) {
      notice('End date cannot be earlier than start date.',true);
      return;
    }

    const payload = {
      user_id:userId,
      package_id:packageId,
      status:$('studentPackageStatus').value,
      starts_at:new Date(startValue + 'T00:00:00').toISOString(),
      ends_at:endValue ? new Date(endValue + 'T23:59:59').toISOString() : null
    };

    const save = $('saveStudentPackage');
    save.disabled = true;
    save.textContent = 'Saving…';

    try {
      const {data:existing,error:lookupError} = await db
        .from('student_packages')
        .select('id')
        .eq('user_id',userId)
        .eq('package_id',packageId)
        .in('status',['active','pending'])
        .limit(1);

      if (lookupError) throw lookupError;

      let result;

      if (existing?.length) {
        result = await db
          .from('student_packages')
          .update(payload)
          .eq('id',existing[0].id);
      } else {
        result = await db.from('student_packages').insert(payload);
      }

      if (result.error) throw result.error;

      $('studentPackageForm').classList.add('hidden');
      notice('Package assigned to student successfully.');

    } catch(err) {
      notice('Package assignment failed: ' + err.message,true);
    } finally {
      save.disabled = false;
      save.textContent = 'Save Assignment';
    }
  };

  $('refreshStudents').onclick = loadStudents;

  // WEBSITE SETTINGS

  const settingFields = {
    site_name:'setSiteName',
    tagline:'setTagline',
    contact_email:'setEmail',
    whatsapp_number:'setWhatsapp',
    seo_title:'setSeoTitle',
    seo_description:'setSeoDescription'
  };

  async function loadSettings() {
    const {data,error} = await db
      .from('gus_site_settings')
      .select('key,value');

    if (error) {
      notice('Website settings table is not ready. Run admin-cms.sql first. ' + error.message,true);
      return;
    }

    (data || []).forEach(x => {
      const id = settingFields[x.key];
      if (id) $(id).value = x.value ?? '';
    });
  }

  $('settingsForm').onsubmit = async e => {
    e.preventDefault();

    const rows = Object.entries(settingFields).map(([key,id]) => ({
      key,
      value:$(id).value.trim()
    }));

    const {error} = await db
      .from('gus_site_settings')
      .upsert(rows,{onConflict:'key'});

    if (error) {
      notice('Settings save failed: ' + error.message,true);
    } else {
      notice('Website settings saved. Public pages need to read these settings to display the new values.');
    }
  };

  $('logoutBtn').onclick = async () => {
    await db.auth.signOut();
    location.replace('admin-login.html');
  };

  // INITIAL LOAD

  (async () => {
    if (await guard()) {
      await loadOverview();
    }
  })();

})();

// HOMEPAGE EDITOR

(() => {
  const db = window.gusSupabase;
  const form = document.getElementById('homepageForm');

  if (!form || !db) return;

  const fields = {
    hero_eyebrow:'homeEyebrow',
    hero_heading:'homeHeading1',
    hero_highlight:'homeHeading2',
    hero_paragraph:'homeParagraph',
    hero_button_primary:'homeButton1',
    hero_button_secondary:'homeButton2',
    hero_banner:'homeBanner',
    hero_banner_alt:'homeBannerAlt'
  };

  async function loadHomepageEditor() {
    const {data,error} = await db
      .from('gus_homepage_content')
      .select('content_key,content_value');

    if (error) {
      console.error(error);
      alert('Load error: ' + error.message);
      return;
    }

    (data || []).forEach(item => {
      const fieldId = fields[item.content_key];
      const field = fieldId ? document.getElementById(fieldId) : null;

      if (field) field.value = item.content_value || '';
    });
  }

  async function saveHomepageEditor(event) {
    event.preventDefault();

    const updates = Object.entries(fields).map(([key,id]) => ({
      content_key:key,
      content_value:document.getElementById(id)?.value.trim() || '',
      updated_at:new Date().toISOString()
    }));

    const button = form.querySelector('[type="submit"]');
    const oldText = button?.textContent || 'Save';

    if (button) {
      button.disabled = true;
      button.textContent = 'Saving...';
    }

    try {
      const {error} = await db
        .from('gus_homepage_content')
        .upsert(updates,{onConflict:'content_key'});

      if (error) throw error;

      alert('Homepage content saved successfully!');

    } catch(error) {
      console.error(error);
      alert('Save failed: ' + error.message);
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = oldText;
      }
    }
  }

  form.addEventListener('submit',saveHomepageEditor);
  loadHomepageEditor();
})();
