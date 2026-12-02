
document.addEventListener("DOMContentLoaded", async () => {
  const layout = document.getElementById("gusDashboardLayout");
  const toggle = document.getElementById("sidebarToggle");
  const overlay = document.getElementById("dashboardOverlay");

  // ----------------------------------
  // SIDEBAR SLIDE
  // ----------------------------------

  function isMobile() {
    return window.innerWidth <= 900;
  }

  function closeSidebar() {
    layout.classList.remove("mobile-sidebar-open");
    overlay.classList.remove("show");
  }

  toggle?.addEventListener("click", () => {
    if (isMobile()) {
      layout.classList.toggle("mobile-sidebar-open");
      overlay.classList.toggle("show");
    } else {
      layout.classList.toggle("sidebar-collapsed");
    }
  });

  overlay?.addEventListener("click", closeSidebar);

  document.querySelectorAll(".dashboard-nav [data-section]")
    .forEach(link => {
      link.addEventListener("click", event => {
        event.preventDefault();

        const sectionId = link.dataset.section;

        document.querySelectorAll(".dashboard-section")
          .forEach(section => {
            section.classList.remove("active-section");
            section.classList.add("hidden-section");
          });

        const target = document.getElementById(sectionId);

        if (target) {
          target.classList.remove("hidden-section");
          target.classList.add("active-section");
        }

        document.querySelectorAll(".dashboard-nav .dash-link")
          .forEach(item => item.classList.remove("active"));

        link.classList.add("active");

        history.replaceState(null, "", "#" + sectionId);
        closeSidebar();
      });
    });

  window.addEventListener("resize", () => {
    if (!isMobile()) closeSidebar();
  });

  document.getElementById("dashboardYear").textContent =
    new Date().getFullYear();

  // ----------------------------------
  // SUPABASE CLIENT
  // ----------------------------------

  const db =
    window.supabaseClient ||
    window.gusSupabase ||
    window.supabaseInstance;

  if (!db || typeof db.from !== "function") {
    showError("Supabase client नहीं मिला। js/supabase-config.js जाँचें।");
    return;
  }

  // ----------------------------------
  // AUTHENTICATION
  // ----------------------------------

  const { data: authData, error: authError } =
    await db.auth.getUser();

  if (authError || !authData?.user) {
    window.location.href = "login.html";
    return;
  }

  const user = authData.user;

  // ----------------------------------
  // HELPERS
  // ----------------------------------

  function setText(id, value) {
    const el = document.getElementById(id);
    if (el) el.textContent = value ?? "";
  }

  function showError(message) {
    const box = document.getElementById("dashboardCourseList");
    if (box) {
      box.innerHTML = "";
      const error = document.createElement("div");
      error.className = "gus-error";
      error.textContent = message;
      box.appendChild(error);
    }
  }

  function makeEmpty(containerId, message) {
    const box = document.getElementById(containerId);
    if (!box) return;

    box.innerHTML = "";
    const empty = document.createElement("div");
    empty.className = "gus-empty";
    empty.textContent = message;
    box.appendChild(empty);
  }

  function safeDate(value) {
    if (!value) return "Not available";
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? "Not available"
      : date.toLocaleDateString();
  }

  function makeCourseCard(course, progress = 0) {
    const article = document.createElement("article");
    article.className = "gus-course-card";

    const title = document.createElement("h3");
    title.textContent = course.title || "Untitled Course";

    const category = document.createElement("p");
    category.textContent = course.category || "Course";

    const progressText = document.createElement("p");
    progressText.textContent = `Progress: ${progress}%`;

    const track = document.createElement("div");
    track.className = "gus-progress-track";

    const fill = document.createElement("span");
    fill.style.width = `${progress}%`;
    track.appendChild(fill);

    const link = document.createElement("a");
    link.className = "gold-button";
    link.href = `course-learning.html?course=${encodeURIComponent(course.id)}`;
    link.textContent = "Continue Learning →";

    article.append(title, category, progressText, track, link);
    return article;
  }

  // ----------------------------------
  // PROFILE
  // ----------------------------------

  const { data: profile, error: profileError } = await db
    .from("profiles")
    .select("full_name")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) {
    console.error("Profile:", profileError);
  }

  const studentName =
    profile?.full_name ||
    user.user_metadata?.full_name ||
    user.email?.split("@")[0] ||
    "Student";

  const firstLetter = studentName.charAt(0).toUpperCase();

  setText("gusStudentName", studentName);
  setText("gusStudentEmail", user.email);
  setText("gusWelcomeName", studentName);
  setText("gusProfileName", studentName);
  setText("gusProfileEmail", user.email);
  setText("gusAvatar", firstLetter);
  setText("gusProfileAvatar", firstLetter);

  // ----------------------------------
  // LOGOUT
  // ----------------------------------

  document.getElementById("gusLogoutBtn")
    ?.addEventListener("click", async () => {
      const button = document.getElementById("gusLogoutBtn");
      button.disabled = true;
      button.textContent = "Logging out...";

      const { error } = await db.auth.signOut();

      if (error) {
        alert(error.message);
        button.disabled = false;
        button.textContent = "Logout";
        return;
      }

      window.location.href = "login.html";
    });

  // ----------------------------------
  // ENROLLMENTS
  // ----------------------------------

  const { data: enrollments, error: enrollmentError } = await db
    .from("enrollments")
    .select("id, course_id, status, enrolled_at")
    .eq("user_id", user.id)
    .eq("status", "active");

  if (enrollmentError) {
    console.error("Enrollments:", enrollmentError);
    showError("Enrolled courses लोड नहीं हो सके। Database permissions जाँचें।");
    return;
  }

  const courseIds = [...new Set(
    (enrollments || []).map(item => item.course_id)
  )];

  setText("gusStatCourses", courseIds.length);

  if (!courseIds.length) {
    makeEmpty("dashboardCourseList", "अभी आपके अकाउंट में कोई Active Course नहीं है।");
    makeEmpty("gusAllCourses", "आपने अभी कोई Course Enroll नहीं किया है।");
    makeEmpty("gusProgressList", "अभी कोई Learning Progress उपलब्ध नहीं है।");
  }

  // ----------------------------------
  // COURSE DETAILS
  // ----------------------------------

  let courses = [];

  if (courseIds.length) {
    const { data, error } = await db
      .from("courses")
      .select("id, title, slug, description, category")
      .in("id", courseIds)
      .eq("is_published", true);

    if (error) {
      console.error("Courses:", error);
      showError("Course details लोड नहीं हुए।");
      return;
    }

    courses = data || [];
  }

  // ----------------------------------
  // LESSONS
  // ----------------------------------

  let lessons = [];

  if (courseIds.length) {
    const { data, error } = await db
      .from("lessons")
      .select("id, course_id, title")
      .in("course_id", courseIds)
      .eq("is_published", true);

    if (error) {
      console.error("Lessons:", error);
    } else {
      lessons = data || [];
    }
  }

  // ----------------------------------
  // COMPLETED LESSONS
  // ----------------------------------

  const { data: progressRows, error: progressError } = await db
    .from("lesson_progress")
    .select("lesson_id")
    .eq("user_id", user.id);

  if (progressError) {
    console.error("Progress:", progressError);
  }

  const completedIds = new Set(
    (progressRows || []).map(row => row.lesson_id)
  );

  // Count only completed lessons belonging to enrolled courses.
  const enrolledLessonIds = new Set(
    lessons.map(lesson => lesson.id)
  );

  const completedCount = [...completedIds]
    .filter(id => enrolledLessonIds.has(id)).length;

  const totalLessons = lessons.length;

  const overallProgress = totalLessons
    ? Math.round((completedCount / totalLessons) * 100)
    : 0;

  setText("gusStatLessons", completedCount);
  setText("gusStatProgress", overallProgress + "%");

  // ----------------------------------
  // COURSE-WISE PROGRESS
  // ----------------------------------

  const dashboardList =
    document.getElementById("dashboardCourseList");

  const allCourses =
    document.getElementById("gusAllCourses");

  const progressList =
    document.getElementById("gusProgressList");

  if (dashboardList) dashboardList.innerHTML = "";
  if (allCourses) allCourses.innerHTML = "";
  if (progressList) progressList.innerHTML = "";

  if (courses.length) {
    courses.forEach(course => {
      const courseLessons = lessons.filter(
        lesson => lesson.course_id === course.id
      );

      const done = courseLessons.filter(
        lesson => completedIds.has(lesson.id)
      ).length;

      const percentage = courseLessons.length
        ? Math.round((done / courseLessons.length) * 100)
        : 0;

      if (dashboardList) {
        dashboardList.appendChild(
          makeCourseCard(course, percentage)
        );
      }

      if (allCourses) {
        allCourses.appendChild(
          makeCourseCard(course, percentage)
        );
      }

      if (progressList) {
        const row = document.createElement("div");
        row.className = "gus-course-card";

        const heading = document.createElement("h3");
        heading.textContent = course.title;

        const detail = document.createElement("p");
        detail.textContent =
          `${done} of ${courseLessons.length} lessons completed`;

        const percent = document.createElement("strong");
        percent.textContent = percentage + "%";

        const track = document.createElement("div");
        track.className = "gus-progress-track";

        const fill = document.createElement("span");
        fill.style.width = percentage + "%";
        track.appendChild(fill);

        row.append(heading, detail, percent, track);
        progressList.appendChild(row);
      }
    });
  } else if (courseIds.length) {
    makeEmpty("dashboardCourseList", "आपके Enrolled Courses अभी Published नहीं हैं।");
    makeEmpty("gusAllCourses", "अभी कोई Published Enrolled Course नहीं मिला।");
  }

  // ----------------------------------
  // CERTIFICATES
  // ----------------------------------

  const { data: certificates, error: certificateError } = await db
    .from("certificates")
    .select("id, course_id, certificate_number, issued_at")
    .eq("user_id", user.id)
    .order("issued_at", { ascending: false });

  if (certificateError) {
    console.error("Certificates:", certificateError);
    makeEmpty("gusCertificateList", "Certificates लोड नहीं हो सके।");
  } else {
    const list = document.getElementById("gusCertificateList");
    const rows = certificates || [];

    setText("gusStatCertificates", rows.length);

    if (!rows.length) {
      makeEmpty("gusCertificateList", "अभी आपके नाम पर कोई Certificate जारी नहीं हुआ है।");
    } else if (list) {
      list.innerHTML = "";

      rows.forEach(certificate => {
        const course = courses.find(
          item => item.id === certificate.course_id
        );

        const card = document.createElement("div");
        card.className = "gus-course-card";

        const heading = document.createElement("h3");
        heading.textContent = course?.title || "Course Certificate";

        const number = document.createElement("p");
        number.textContent =
          "Certificate No: " + certificate.certificate_number;

        const date = document.createElement("p");
        date.textContent = "Issued: " + safeDate(certificate.issued_at);

        card.append(heading, number, date);
        list.appendChild(card);
      });
    }
  }

  // ----------------------------------
  // STUDENT PACKAGE
  // ----------------------------------

  const { data: studentPackage, error: packageError } = await db
    .from("student_packages")
    .select("status, package_id, start_date, end_date")
    .eq("user_id", user.id)
    .eq("status", "active")
    .order("start_date", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (packageError) {
    console.error("Package:", packageError);
    setText("gusCurrentPlan", "Package details unavailable");
    setText("gusPackageStatus", "Package information could not be loaded.");
  } else if (!studentPackage) {
    setText("gusCurrentPlan", "No Active Package");
    setText("gusPackageStatus", "आपके अकाउंट में अभी कोई Active Package नहीं है।");
  } else {
    const { data: packageInfo, error: packageInfoError } = await db
      .from("gus_packages")
      .select("name")
      .eq("id", studentPackage.package_id)
      .maybeSingle();

    if (packageInfoError) {
      console.error("Package details:", packageInfoError);
      setText("gusCurrentPlan", "Active Package");
    } else {
      setText(
        "gusCurrentPlan",
        packageInfo?.name || "Active Package"
      );
    }

    setText(
      "gusPackageStatus",
      "Status: Active" +
      (studentPackage.end_date
        ? " · Valid until " + safeDate(studentPackage.end_date)
        : "")
    );
  }

  setText("gusAccountStatus", "Authenticated");

});
