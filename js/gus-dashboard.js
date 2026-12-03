(() => {
  "use strict";

  const db = window.gusSupabase;
  const $ = id => document.getElementById(id);

  const escapeHTML = value =>
    String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[char]);

    function gusHeading(title, subtitle) {
  return `
    <div class="page-heading">
      <h1>${escapeHTML(title)}</h1>
      <p>${escapeHTML(subtitle)}</p>
    </div>
  `;
}

  const groups = [
    {
      title: "Learning",
      items: [
        ["trainings", "🎓", "Trainings"],
        ["my-courses", "▣", "My Courses"],
        ["my-profile", "♙", "My Profile"],
        ["certificate", "♧", "Certificate"]
      ]
    },
    {
      title: "Affiliate",
      items: [
        ["affiliate-dashboard", "▦", "Affiliate Dashboard"],
        ["leaderboard", "♜", "Leaderboard"],
        ["affiliate-link", "↗", "Affiliate Link"],
        ["royalty-income", "♛", "Royalty Income"],
        ["community", "☏", "Community"],
        ["create-new-id", "＋", "Create a New ID"],
        ["my-team", "♧", "My Team"],
        ["industry-earning", "₹", "Industry Earning"],
        ["my-managers", "♙", "My Managers"]
      ]
    },
    {
      title: "Account & Plans",
      items: [
        ["bank-kyc", "▤", "Bank & KYC"],
        ["my-plan", "♕", "My Plan"],
        ["upgrade-plan", "⬆", "Upgrade Plan"],
        ["security", "♧", "Security"]
      ]
    },
    {
      title: "Career & Earnings",
      items: [
        ["freelance", "▣", "Freelance"],
        ["withdrawal-request", "⇧", "Withdrawal Request"],
        ["qualification", "♙", "Qualification"],
        ["payout", "₹", "Payout"],
        ["transaction", "▤", "Transaction"],
        ["job-section", "▣", "Job Section"],
        ["marketing-material", "▧", "Marketing Material"]
      ]
    }
  ];

  let currentUser = null;
  let currentProfile = null;
  let currentPackage = null;
  let currentPackages = [];
  let courseCount = 0;
  let certificateCount = 0;

  function getCurrentPage() {
    const params = new URLSearchParams(location.search);
    const requested = params.get("page") || "affiliate-dashboard";
    const allItems = groups.flatMap(group => group.items);
    return allItems.some(item => item[0] === requested)
      ? requested
      : "affiliate-dashboard";
  }

  function getPageTitle(slug) {
    for (const group of groups) {
      const found = group.items.find(item => item[0] === slug);
      if (found) return found[2];
    }
    return "Affiliate Dashboard";
  }

  function renderNavigation(activePage) {
    $("dashboardNav").innerHTML = groups.map(group => `
      <div class="nav-group">${escapeHTML(group.title)}</div>
      ${group.items.map(item => `
        <a class="nav-link ${item[0] === activePage ? "active" : ""}"
           href="student-dashboard.html?page=${encodeURIComponent(item[0])}">
          <span class="nav-icon">${item[1]}</span>
          <span>${escapeHTML(item[2])}</span>
        </a>
      `).join("")}
    `).join("");
  }

  function initials(name) {
    return (String(name || "Student").trim()[0] || "S").toUpperCase();
  }

  function studentName() {
    return currentProfile?.full_name ||
      currentUser?.user_metadata?.full_name ||
      "Student";
  }

  function setUserIdentity() {
    const name = studentName();
    const initial = initials(name);

    $("sideName").textContent = name;
    $("sideAvatar").textContent = initial;
    $("topAvatar").textContent = initial;
  }

  async function loadAccountData() {
    const profileResult = await db
      .from("profiles")
      .select("full_name")
      .eq("id", currentUser.id)
      .maybeSingle();

    if (profileResult.error) {
      console.warn("Profile query:", profileResult.error.message);
    } else {
      currentProfile = profileResult.data;
    }

    // Load every active package assignment.
    const packageResult = await db
      .from("student_packages")
      .select("id,package_id,starts_at,ends_at,status")
      .eq("user_id", currentUser.id)
      .eq("status", "active")
      .order("assigned_at", { ascending: false });

    currentPackages = [];

    if (packageResult.error) {
      console.warn("Package query:", packageResult.error.message);
    } else {
      const now = Date.now();

      const validAssignments = (packageResult.data || []).filter(row =>
        (!row.starts_at || new Date(row.starts_at).getTime() <= now) &&
        (!row.ends_at || new Date(row.ends_at).getTime() >= now)
      );

      const packageIds = [
        ...new Set(validAssignments.map(row => row.package_id))
      ];

      if (packageIds.length) {
        const {
          data: packageRows,
          error: packageInfoError
        } = await db
          .from("gus_packages")
          .select("id,name,display_name,price")
          .in("id", packageIds);

        if (packageInfoError) {
          console.warn("Package details query:", packageInfoError.message);
        } else {
          const byId = new Map(
            (packageRows || []).map(row => [row.id, row])
          );

          currentPackages = validAssignments
            .map(row => ({
              ...row,
              package: byId.get(row.package_id)
            }))
            .filter(row => row.package);
        }
      }
    }

    currentPackage = currentPackages[0] || null;

    courseCount = 0;

    if (currentPackages.length) {
      const ids = currentPackages.map(row => row.package_id);

      const { data: mappings, error: mappingError } = await db
        .from("gus_package_courses")
        .select("course_id")
        .in("package_id", ids);

      if (mappingError) {
        console.warn("Package course count:", mappingError.message);
      } else {
        courseCount = new Set(
          (mappings || []).map(row => row.course_id)
        ).size;
      }
    }

    const certificateResult = await db
      .from("certificates")
      .select("id", { count: "exact", head: true })
      .eq("user_id", currentUser.id);

    if (!certificateResult.error) {
      certificateCount = certificateResult.count || 0;
    } else {
      console.warn("Certificates query:", certificateResult.error.message);
    }

    setUserIdentity();
  }

  async function dashboardView() {
    const host = $("pageView");
    let activePeriod = "7";

    const money = value =>
      "₹" + Number(value || 0).toLocaleString("en-IN", {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2
      });

    const safeDate = value => new Date(value).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short"
    });

    const getStartDate = period => {
      const date = new Date();
      date.setHours(0, 0, 0, 0);

      if (period === "today") return date;

      if (period !== "all") {
        date.setDate(date.getDate() - Number(period) + 1);
      }

      return date;
    };

    const filters = [
      { id: "today", label: "Today", color: "#eb4325" },
      { id: "7", label: "7 Days", color: "#7c3aed" },
      { id: "15", label: "15 Days", color: "#d97706" },
      { id: "30", label: "30 Days", color: "#059669" },
      { id: "all", label: "All Time", color: "#db2777" }
    ];

    host.innerHTML = `
      <div style="padding:4px 0 25px">
        <div style="
          display:flex;
          align-items:center;
          justify-content:space-between;
          flex-wrap:wrap;
          gap:12px;
          margin-bottom:22px
        ">
          <div>
            <div style="color:#8492a8;font-size:13px">
              Dashboard › Affiliate Dashboard
            </div>
            <h1 style="margin:7px 0;color:var(--text,#172033)">
              Affiliate Dashboard
            </h1>
          </div>

          <button id="gusRefreshDashboard"
            style="padding:10px 16px;border:1px solid #d5dceb;
            background:white;border-radius:10px;cursor:pointer">
            ↻ Refresh
          </button>
        </div>

        <div id="gusAffiliateContent">
          <div class="content-card">Loading affiliate dashboard...</div>
        </div>
      </div>
    `;

    const content = $("gusAffiliateContent");

    const loadData = async () => {
      content.innerHTML = `
        <div class="content-card">Loading your income records...</div>
      `;

      const { data: records, error } = await db
        .from("affiliate_commissions")
        .select(`
          id,
          package_id,
          referred_user_id,
          sale_amount,
          commission_percent,
          commission_amount,
          status,
          created_at
        `)
        .eq("affiliate_user_id", currentUser.id)
        .order("created_at", { ascending: false })
        .limit(1000);

      if (error) {
        content.innerHTML = `
          <div class="content-card">
            <h2>Income data load नहीं हुआ</h2>
            <p>${escapeHTML(error.message)}</p>
          </div>
        `;
        return;
      }

      const allRecords = records || [];

      const earned = item =>
        ["approved", "paid"].includes(
          String(item.status || "").toLowerCase()
        );

      const totalIncome = allRecords
        .filter(earned)
        .reduce((sum, item) =>
          sum + Number(item.commission_amount || 0), 0
        );

      const pendingIncome = allRecords
        .filter(item => String(item.status).toLowerCase() === "pending")
        .reduce((sum, item) =>
          sum + Number(item.commission_amount || 0), 0
        );

      const sumIncome = items => items
        .filter(earned)
        .reduce((sum, item) =>
          sum + Number(item.commission_amount || 0), 0
        );

      const todayStart = getStartDate("today");
      const sevenStart = getStartDate("7");
      const thirtyStart = getStartDate("30");

      const todayIncome = sumIncome(allRecords.filter(item =>
        new Date(item.created_at) >= todayStart
      ));

      const sevenIncome = sumIncome(allRecords.filter(item =>
        new Date(item.created_at) >= sevenStart
      ));

      const thirtyIncome = sumIncome(allRecords.filter(item =>
        new Date(item.created_at) >= thirtyStart
      ));

      const profileName =
        currentUser.user_metadata?.full_name ||
        currentUser.user_metadata?.name ||
        currentUser.email?.split("@")[0] ||
        "Student";

      const shortId = "GUS" + currentUser.id
        .replace(/-/g, "")
        .slice(-6)
        .toUpperCase();

      const selectedRecords = allRecords.filter(item => {
        if (activePeriod === "all") return true;
        return new Date(item.created_at) >= getStartDate(activePeriod);
      });

      const selectedIncome = sumIncome(selectedRecords);

      const periods = [
        { id: "today", label: "Today" },
        { id: "7", label: "7 Days" },
        { id: "15", label: "15 Days" },
        { id: "30", label: "30 Days" },
        { id: "all", label: "All Time" }
      ];

      const weekly = [];

      for (let i = 6; i >= 0; i--) {
        const day = new Date();
        day.setHours(0, 0, 0, 0);
        day.setDate(day.getDate() - i);

        const nextDay = new Date(day);
        nextDay.setDate(nextDay.getDate() + 1);

        const amount = sumIncome(allRecords.filter(item => {
          const date = new Date(item.created_at);
          return date >= day && date < nextDay;
        }));

        weekly.push({
          label: day.toLocaleDateString("en-IN", { weekday: "short" }),
          amount
        });
      }

      const maxWeekly = Math.max(
        ...weekly.map(item => item.amount),
        1
      );

      content.innerHTML = `
        <style>
          .gus-profile-card {
            display:flex;
            align-items:center;
            justify-content:space-between;
            gap:18px;
            flex-wrap:wrap;
            padding:24px;
            margin-bottom:22px;
            border:1px solid #e0e7f0;
            border-radius:22px;
            background:linear-gradient(135deg,#ffffff,#f5f8ff);
            box-shadow:0 5px 20px rgba(20,40,80,.05);
          }

          .gus-profile-left {
            display:flex;
            align-items:center;
            gap:17px;
          }

          .gus-avatar {
            width:76px;
            height:76px;
            display:grid;
            place-items:center;
            border-radius:50%;
            background:linear-gradient(135deg,#172554,#c9973c);
            color:white;
            font-size:25px;
            font-weight:800;
            border:4px solid #fff;
            box-shadow:0 3px 12px #0002;
          }

          .gus-profile-name {
            font-size:23px;
            font-weight:850;
            color:#101828;
            margin:0 0 9px;
            text-transform:uppercase;
          }

          .gus-id-button {
            border:1px solid #dce3ee;
            background:#fff;
            padding:7px 10px;
            border-radius:8px;
            font-size:12px;
            cursor:pointer;
          }

          .gus-performance-grid {
            display:grid;
            grid-template-columns:repeat(3,minmax(0,1fr));
            gap:15px;
            margin-bottom:22px;
          }

          .gus-performance-card {
            min-height:112px;
            padding:19px 20px;
            border-radius:22px;
            color:#fff;
            position:relative;
            overflow:hidden;
            box-shadow:0 9px 18px rgba(0,0,0,.12);
          }

          .gus-performance-card:after {
            content:"";
            position:absolute;
            width:180px;
            height:180px;
            border:1px solid #ffffff45;
            border-radius:50%;
            right:-60px;
            top:35px;
            box-shadow:0 0 0 15px #ffffff0b,
                       0 0 0 32px #ffffff0b;
          }

          .gus-performance-card h2 {
            font-size:27px;
            margin:0 0 8px;
            color:white;
            position:relative;
            z-index:1;
          }

          .gus-performance-card p {
            font-size:13px;
            font-weight:700;
            margin:0;
            position:relative;
            z-index:1;
          }

          .gus-performance-card small {
            display:inline-block;
            margin-top:9px;
            padding:3px 9px;
            border:1px solid #ffffff55;
            border-radius:20px;
            font-size:10px;
            position:relative;
            z-index:1;
          }

          .gus-card-today {
            background:linear-gradient(120deg,#071b50,#087ce5);
          }

          .gus-card-seven {
            background:linear-gradient(120deg,#713600,#f0a000);
          }

          .gus-card-thirty {
            background:linear-gradient(120deg,#242b38,#8993a2);
          }

          .gus-card-all {
            background:linear-gradient(120deg,#8c0617,#e21e35);
          }

          .gus-card-pending {
            background:linear-gradient(120deg,#500b70,#bd32d2);
          }

          .gus-income-panel {
            background:#fff;
            border:1px solid #e3e8f0;
            border-radius:20px;
            padding:22px;
            margin-bottom:22px;
          }

          .gus-filter-row {
            display:flex;
            gap:10px;
            flex-wrap:wrap;
            margin:18px 0;
          }

          .gus-filter {
            padding:10px 18px;
            border-radius:11px;
            border:1px solid var(--filter-color);
            background:#fff;
            color:var(--filter-color);
            font-size:13px;
            font-weight:750;
            cursor:pointer;
            transition:.2s ease;
          }

          .gus-filter:hover,
          .gus-filter.active {
            background:var(--filter-color);
            color:#fff;
            transform:translateY(-2px);
            box-shadow:0 5px 13px color-mix(in srgb,var(--filter-color) 25%,transparent);
          }

          .gus-selected-income {
            padding:18px;
            border-radius:15px;
            background:linear-gradient(120deg,#101d42,#203e72);
            color:#fff;
          }

          .gus-selected-income h2 {
            font-size:29px;
            color:#f5ca72;
            margin:7px 0 0;
          }

          .gus-chart {
            display:flex;
            align-items:flex-end;
            justify-content:space-around;
            gap:12px;
            height:190px;
            padding:20px 8px 0;
            border-bottom:1px solid #e4e9f1;
          }

          .gus-chart-item {
            flex:1;
            display:flex;
            flex-direction:column;
            align-items:center;
            justify-content:flex-end;
            height:100%;
            gap:8px;
            min-width:0;
          }

          .gus-chart-bar {
            width:min(42px,75%);
            min-height:4px;
            border-radius:8px 8px 2px 2px;
            background:linear-gradient(180deg,#f2c66d,#24477f);
          }

          .gus-chart-label {
            font-size:11px;
            color:#697586;
          }

          .gus-history-table {
            width:100%;
            border-collapse:collapse;
            min-width:570px;
          }

          .gus-history-table th,
          .gus-history-table td {
            padding:12px 10px;
            border-bottom:1px solid #edf0f5;
            text-align:left;
            font-size:13px;
          }

          .gus-history-table th {
            color:#718096;
            background:#f8fafc;
          }

          .gus-status {
            display:inline-block;
            padding:4px 9px;
            border-radius:20px;
            font-size:11px;
            font-weight:700;
            background:#f1f5f9;
            color:#475569;
          }

          @media(max-width:850px) {
            .gus-performance-grid {
              grid-template-columns:repeat(2,minmax(0,1fr));
            }
          }

          @media(max-width:520px) {
            .gus-performance-grid {
              grid-template-columns:1fr;
            }

            .gus-profile-name {
              font-size:18px;
            }

            .gus-profile-card {
              padding:17px;
            }

            .gus-filter {
              flex:1 1 28%;
              padding:10px 8px;
            }
          }
        </style>

        <!-- PROFILE CARD -->
        <section class="gus-profile-card">
          <div class="gus-profile-left">
            <div class="gus-avatar">
              ${escapeHTML(profileName.slice(0, 1).toUpperCase())}
            </div>

            <div>
              <h2 class="gus-profile-name">
                ${escapeHTML(profileName)}
                <span style="color:#1685e8">●</span>
              </h2>

              <button class="gus-id-button" id="gusCopyId">
                ID: <b style="color:#8b36d8">${shortId}</b>
                &nbsp; ▣ Copy ID
              </button>

              <span style="font-size:11px;color:#8792a4;margin-left:5px">
                Member
              </span>
            </div>
          </div>

          <div style="
            background:linear-gradient(100deg,#07834c,#f28a13);
            color:#fff;
            padding:9px 17px;
            border-radius:10px;
            font-weight:800;
            font-size:13px
          ">
            GROW UP SKILL
          </div>
        </section>

        <!-- PERFORMANCE CARDS -->
        <section class="gus-performance-grid">

          <div class="gus-performance-card gus-card-today">
            <h2>${money(todayIncome)}</h2>
            <p>Today Performance</p>
            <small>✓ Verified Income</small>
          </div>

          <div class="gus-performance-card gus-card-seven">
            <h2>${money(sevenIncome)}</h2>
            <p>7 Days Performance</p>
            <small>✓ Verified Income</small>
          </div>

          <div class="gus-performance-card gus-card-thirty">
            <h2>${money(thirtyIncome)}</h2>
            <p>30 Days Performance</p>
            <small>✓ Verified Income</small>
          </div>

          <div class="gus-performance-card gus-card-all">
            <h2>${money(totalIncome)}</h2>
            <p>All-Time Performance</p>
            <small>✓ Verified Income</small>
          </div>

          <div class="gus-performance-card gus-card-pending">
            <h2>${money(pendingIncome)}</h2>
            <p>Pending Commission</p>
            <small>Awaiting Verification</small>
          </div>

        </section>

        <!-- INCOME OVERVIEW -->
        <section class="gus-income-panel">
          <h2 style="margin:0;color:#172033;font-size:20px">
            Income Overview
          </h2>

          <p style="margin:6px 0;color:#8290a4;font-size:13px">
            Select a period to view your commission income
          </p>

          <div class="gus-filter-row">
            ${filters.map(filter => `
              <button
                type="button"
                class="gus-filter ${activePeriod === filter.id ? "active" : ""}"
                data-gus-period="${filter.id}"
                style="--filter-color:${filter.color}"
              >
                ${filter.label}
              </button>
            `).join("")}
          </div>

          <div class="gus-selected-income">
            <div style="font-size:12px;color:#d5dfef">
              ${periods.find(p => p.id === activePeriod).label} Verified Income
            </div>

            <h2>${money(selectedIncome)}</h2>

            <div style="font-size:11px;color:#c5d1e3;margin-top:5px">
              Approved and paid commissions only
            </div>
          </div>
        </section>

        <!-- WEEKLY PERFORMANCE -->
        <section class="gus-income-panel">
          <h2 style="margin:0 0 5px;color:#172033">
            Weekly Performance
          </h2>

          <p style="margin:0;color:#8492a8;font-size:13px">
            Last 7 days daily commission trend
          </p>

          <div class="gus-chart">
            ${weekly.map(day => `
              <div class="gus-chart-item">
                <div style="font-size:10px;color:#7b8798">
                  ${money(day.amount)}
                </div>

                <div class="gus-chart-bar"
                  style="height:${Math.max(4, day.amount / maxWeekly * 115)}px">
                </div>

                <div class="gus-chart-label">${day.label}</div>
              </div>
            `).join("")}
          </div>
        </section>

        <!-- COMMISSION HISTORY -->
        <section class="gus-income-panel">
          <h2 style="margin:0 0 15px;color:#172033">
            Commission History
          </h2>

          ${
            selectedRecords.length
              ? `
                <div style="overflow-x:auto">
                  <table class="gus-history-table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Sale Amount</th>
                        <th>Rate</th>
                        <th>Commission</th>
                        <th>Status</th>
                      </tr>
                    </thead>

                    <tbody>
                      ${selectedRecords.map(item => `
                        <tr>
                          <td>${safeDate(item.created_at)}</td>
                          <td>${money(item.sale_amount)}</td>
                          <td>${Number(item.commission_percent)}%</td>
                          <td><b>${money(item.commission_amount)}</b></td>
                          <td>
                            <span class="gus-status">
                              ${escapeHTML(item.status)}
                            </span>
                          </td>
                        </tr>
                      `).join("")}
                    </tbody>
                  </table>
                </div>
              `
              : `
                <div style="
                  text-align:center;
                  padding:28px 10px;
                  color:#8994a5
                ">
                  No commission records found for this period.
                </div>
              `
          }
        </section>
      `;

      // Income filters
      content.querySelectorAll("[data-gus-period]").forEach(button => {
        button.addEventListener("click", () => {
          activePeriod = button.dataset.gusPeriod;
          loadData();
        });
      });

      // Copy member ID
      $("gusCopyId")?.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(shortId);
          $("gusCopyId").textContent = "✓ Copied";
        } catch (error) {
          $("gusCopyId").textContent = shortId;
        }
      });
    };

    $("gusRefreshDashboard")?.addEventListener("click", loadData);

    await loadData();
  }  function profileView() {
    return `
      <div class="page-heading">
        <h1>My Profile</h1>
        <p>Your registered account information</p>
      </div>
      <div class="content-card">
        <div class="profile-main">
          <div class="profile-large-avatar">${escapeHTML(initials(studentName()))}</div>
          <div class="profile-info">
            <h1>${escapeHTML(studentName())}</h1>
            <p>GROW UP SKILL Student</p>
          </div>
        </div>
        <div style="margin-top:22px">
          <div class="info-row"><span>Full Name</span><strong>${escapeHTML(studentName())}</strong></div>
          <div class="info-row"><span>Email</span><strong>${escapeHTML(currentUser.email || "—")}</strong></div>
          <div class="info-row"><span>Account ID</span><strong>${escapeHTML(currentUser.id)}</strong></div>
          <div class="info-row"><span>Active Courses</span><strong>${courseCount}</strong></div>
          <div class="info-row"><span>Certificates</span><strong>${certificateCount}</strong></div>
        </div>
        <div class="notice">Profile editing will be enabled after the secure profile-update workflow is added.</div>
      </div>
    `;
  }

  function planView() {
    return `
      <div class="page-heading">
        <h1>My Plan</h1>
        <p>All packages currently assigned to your account</p>
      </div>
      ${currentPackages.length ? currentPackages.map(item => `
        <div class="content-card" style="margin-bottom:16px">
          <h2>${escapeHTML(item.package?.display_name || item.package?.name || "Package")}</h2>
          <div class="info-row"><span>Status</span><strong>Active</strong></div>
          <div class="info-row"><span>Price</span><strong>${item.package?.price == null ? "Not announced" : "₹" + escapeHTML(item.package.price)}</strong></div>
          <div class="info-row"><span>Start date</span><strong>${item.starts_at ? new Date(item.starts_at).toLocaleDateString() : "—"}</strong></div>
          <div class="info-row"><span>End date</span><strong>${item.ends_at ? new Date(item.ends_at).toLocaleDateString() : "No expiry set"}</strong></div>
        </div>
      `).join("") : `<div class="content-card"><p>No active package is currently assigned to your account.</p></div>`}
    `;
  }

  async function coursesView() {
    const host = $("pageView");

    host.innerHTML = `
      <div class="content-card">
        Loading your package courses...
      </div>
    `;

    try {
      if (!currentPackages || !currentPackages.length) {
        return `
          <div class="page-heading">
            <h1>My Courses</h1>
            <p>Courses included in your active packages</p>
          </div>

          <div class="content-card">
            <div class="empty-message">
              No active package found for your account.
            </div>
            <a href="courses.html">Explore Courses →</a>
          </div>
        `;
      }

      const packageIds = [
        ...new Set(currentPackages.map(p => p.package_id))
      ];

      const mappingPromise = db
        .from("gus_package_courses")
        .select("package_id,course_id")
        .in("package_id", packageIds);

      const mappingResult = await Promise.race([
        mappingPromise,
        new Promise((_, reject) =>
          setTimeout(
            () => reject(new Error("Package courses request timed out. Please refresh.")),
            15000
          )
        )
      ]);

      if (mappingResult.error) {
        throw mappingResult.error;
      }

      const mappings = mappingResult.data || [];

      const courseIds = [
        ...new Set(mappings.map(item => item.course_id))
      ];

      if (!courseIds.length) {
        return `
          <div class="page-heading">
            <h1>My Courses</h1>
          </div>

          <div class="content-card">
            No courses have been assigned to your active packages yet.
          </div>
        `;
      }

      const coursePromise = db
        .from("courses")
        .select(`
          id,
          title,
          description,
          thumbnail_url,
          category,
          is_published
        `)
        .in("id", courseIds)
        .eq("is_published", true)
        .order("title");

      const courseResult = await Promise.race([
        coursePromise,
        new Promise((_, reject) =>
          setTimeout(
            () => reject(new Error("Courses request timed out. Please refresh.")),
            15000
          )
        )
      ]);

      if (courseResult.error) {
        throw courseResult.error;
      }

      const courses = courseResult.data || [];

      // COURSE LESSONS & STUDENT PROGRESS
      const { data: lessonRows, error: lessonError } = await db
        .from("lessons")
        .select("id, course_id")
        .in("course_id", courseIds)
        .eq("is_published", true);

      if (lessonError) {
        throw lessonError;
      }

      const { data: progressRows, error: progressError } = await db
        .from("lesson_progress")
        .select("lesson_id")
        .eq("user_id", currentUser.id);

      if (progressError) {
        console.warn("Lesson progress:", progressError.message);
      }

      const completedLessonIds = new Set(
        (progressRows || []).map(row => row.lesson_id)
      );

      const lessonProgressMap = new Map();

      courses.forEach(course => {
        const courseLessons = (lessonRows || []).filter(
          lesson => lesson.course_id === course.id
        );

        const completed = courseLessons.filter(
          lesson => completedLessonIds.has(lesson.id)
        ).length;

        const total = courseLessons.length;

        lessonProgressMap.set(course.id, {
          completed,
          total,
          percentage: total
            ? Math.round((completed / total) * 100)
            : 0
        });
      });

      const packageNames = new Map(
        currentPackages.map(item => [
          item.package_id,
          item.package?.display_name ||
          item.package?.name ||
          "Package"
        ])
      );

      const coursePackages = new Map();

      mappings.forEach(item => {
        if (!coursePackages.has(item.course_id)) {
          coursePackages.set(item.course_id, []);
        }

        const name = packageNames.get(item.package_id);

        if (name && !coursePackages.get(item.course_id).includes(name)) {
          coursePackages.get(item.course_id).push(name);
        }
      });

      if (!courses.length) {
        return `
          <div class="page-heading">
            <h1>My Courses</h1>
          </div>

          <div class="content-card">
            Your package has assigned courses, but none are published yet.
            Please check again later.
          </div>
        `;
      }

      return `
        <div class="page-heading">
          <h1>My Courses</h1>
          <p>Courses included in all your active packages</p>
        </div>

        <div class="info-row">
          <span>Available courses</span>
          <strong>${courses.length}</strong>
        </div>

        <div class="course-grid"
          style="
            display:grid;
            grid-template-columns:repeat(auto-fit,minmax(240px,1fr));
            gap:16px;
            margin-top:18px;
          ">

          ${courses.map(course => `
            <article class="content-card">

              ${course.thumbnail_url ? `
                <img
                  src="${escapeHTML(course.thumbnail_url)}"
                  alt="${escapeHTML(course.title)}"
                  style="
                    width:100%;
                    height:150px;
                    object-fit:cover;
                    border-radius:10px;
                    margin-bottom:12px;
                  "
                >
              ` : ""}

              <small>${escapeHTML(course.category || "Course")}</small>

              <h2>${escapeHTML(course.title)}</h2>

              <p>${escapeHTML(course.description || "")}</p>

              ${(() => {
                const progress = lessonProgressMap.get(course.id) || {
                  completed: 0,
                  total: 0,
                  percentage: 0
                };

                return `
                  <div style="margin:16px 0">
                    <div style="
                      display:flex;
                      justify-content:space-between;
                      align-items:center;
                      gap:10px;
                      margin-bottom:8px;
                      font-size:13px;
                    ">
                      <strong>Course Progress</strong>
                      <strong style="color:#bd8d35">
                        ${progress.percentage}%
                      </strong>
                    </div>

                    <div style="
                      height:9px;
                      background:#e8edf5;
                      border-radius:20px;
                      overflow:hidden;
                    ">
                      <div style="
                        width:${progress.percentage}%;
                        height:100%;
                        background:linear-gradient(90deg,#c9973c,#f2c66d);
                        border-radius:20px;
                      "></div>
                    </div>

                    <small style="
                      display:block;
                      margin-top:7px;
                      color:#778399;
                    ">
                      ${progress.completed} of ${progress.total} lessons completed
                    </small>
                  </div>
                `;
              })()}

              <p class="muted">
                Included in:
                ${escapeHTML(
                  (coursePackages.get(course.id) || []).join(", ")
                )}
              </p>

              <a
                class="primary-action"
                href="course-learning.html?course=${encodeURIComponent(course.id)}"
              >
                Start Learning →
              </a>

            </article>
          `).join("")}

        </div>
      `;

    } catch (error) {
      console.error("My Courses Error:", error);

      return `
        <div class="page-heading">
          <h1>My Courses</h1>
        </div>

        <div class="content-card">
          <h2>Unable to load courses</h2>
          <p>${escapeHTML(error.message || "Unknown error")}</p>

          <button
            class="primary-action"
            onclick="location.reload()"
          >
            Retry
          </button>
        </div>
      `;
    }
  }

  function certificateView() {
    return `
      <div class="page-heading">
        <h1>Certificate</h1>
        <p>Your officially issued course certificates</p>
      </div>
      <div class="content-card">
        <h2>Certificate Summary</h2>
        <div class="info-row"><span>Certificates issued</span><strong>${certificateCount}</strong></div>
        <div class="empty-message">
          ${
            certificateCount
              ? "Your certificate records are available. The certificate list and download feature will be connected next."
              : "No certificate has been issued to your account yet."
          }
        </div>
      </div>
    `;
  }

  async function moduleView(page, title) {
    const heading = `<div class="page-heading"><h1>${escapeHTML(title)}</h1><p>GROW UP SKILL Student Portal</p></div>`;
    const card = html => `${heading}<div class="content-card">${html}</div>`;
    const money = n => "₹" + Number(n || 0).toLocaleString("en-IN", {maximumFractionDigits:2});
    const date = v => v ? new Date(v).toLocaleDateString("en-IN") : "—";
    const rows = (items, empty) => items.length ? `<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse"><tbody>${items.join("")}</tbody></table></div>` : `<p class="empty-message">${empty}</p>`;
    const tr = (a,b) => `<tr><td style="padding:12px;border-bottom:1px solid #e8e8e8">${escapeHTML(a)}</td><td style="padding:12px;border-bottom:1px solid #e8e8e8;text-align:right">${escapeHTML(b)}</td></tr>`;
    const notice = msg => `<div class="notice">${escapeHTML(msg)}</div>`;

    if (page === "trainings") return await coursesView();

    if (page === "my-team") {
      const {data,error} = await db.from("affiliate_referrals").select("id,referred_user_id,referral_code,created_at").eq("affiliate_user_id",currentUser.id).order("created_at",{ascending:false});
      if (error) throw error;
      const list = (data||[]).map(x => tr(String(x.referred_user_id).slice(0,8)+"…", date(x.created_at)));
      return card(`<h2>My Team / Referrals</h2><p>Total referrals: <b>${(data||[]).length}</b></p>${rows(list,"No referral records found yet.")}${notice("Privacy protection: other members’ profile details are not exposed by the current database policy.")}`);
    }

    if (page === "payout") {
      const {data,error} = await db.from("affiliate_payouts").select("id,amount,status,payout_reference,admin_note,created_at,paid_at").eq("affiliate_user_id",currentUser.id).order("created_at",{ascending:false});
      if (error) throw error;
      const list = (data||[]).map(x => tr(`${money(x.amount)} · ${x.status||"—"}`, `${date(x.paid_at||x.created_at)}${x.payout_reference?" · Ref: "+x.payout_reference:""}`));
      return card(`<h2>My Payout Records</h2>${rows(list,"No payout records found.")}${notice("This page is read-only. Payout requests and approvals are not enabled by the current RLS policies.")}`);
    }

    if (page === "transaction") {
      const [purchase,payout,commission] = await Promise.all([
        db.from("gus_purchase_requests").select("id,amount,status,payment_status,transaction_reference,created_at").eq("user_id",currentUser.id).order("created_at",{ascending:false}),
        db.from("package_payments").select("id,created_at").eq("user_id",currentUser.id).order("created_at",{ascending:false}),
        db.from("affiliate_commissions").select("id,commission_amount,status,created_at").eq("affiliate_user_id",currentUser.id).order("created_at",{ascending:false})
      ]);
      for (const r of [purchase,payout,commission]) if (r.error) throw r.error;
      const list = [
        ...(purchase.data||[]).map(x=>tr(`Package request · ${money(x.amount)} · ${x.status}/${x.payment_status}`,`${date(x.created_at)}${x.transaction_reference?" · "+x.transaction_reference:""}`)),
        ...(payout.data||[]).map(x=>tr("Package payment record",date(x.created_at))),
        ...(commission.data||[]).map(x=>tr(`Affiliate commission · ${money(x.commission_amount)} · ${x.status}`,date(x.created_at)))
      ];
      return card(`<h2>Transaction History</h2>${rows(list,"No transaction records found.")}${notice("Only records visible to your account are shown. A submitted reference is not proof of payment verification.")}`);
    }

    if (page === "qualification") {
      const [progress,certs] = await Promise.all([
        db.from("lesson_progress").select("id",{count:"exact",head:true}).eq("user_id",currentUser.id),
        db.from("certificates").select("id,certificate_number,course_id,issued_at").eq("user_id",currentUser.id).order("issued_at",{ascending:false})
      ]);
      if (progress.error) throw progress.error;
      if (certs.error) throw certs.error;
      return card(`<h2>Learning Qualification</h2>${tr("Completed lesson records",String(progress.count||0))}${tr("Issued certificates",String((certs.data||[]).length))}${notice("Qualification is based only on recorded lesson progress and certificates. No unearned qualification is displayed.")}`);
    }

    if (page === "security") {
      return card(`<h2>Account Security</h2><p>Use a password reset email to update your sign-in password.</p><button class="primary-action" id="gusSendPasswordReset" type="button">Send password reset email</button><p id="gusSecurityMessage" aria-live="polite"></p>${notice("Never share your password or OTP with anyone.")}`);
    }

    if (page === "royalty-income" || page === "industry-earning") {
      const {data,error} = await db.from("affiliate_commissions").select("commission_amount,status,created_at").eq("affiliate_user_id",currentUser.id).order("created_at",{ascending:false});
      if (error) throw error;
      const total = (data||[]).reduce((n,x)=>n+Number(x.commission_amount||0),0);
      return card(`<h2>${escapeHTML(title)}</h2>${tr("Commission records",String((data||[]).length))}${tr("Recorded commission total",money(total))}${notice("The database currently stores affiliate commissions, not separate royalty or industry-wise earning ledgers. This total must not be treated as withdrawable balance.")}`);
    }

    const info = {
      leaderboard: "A fair leaderboard needs a privacy-safe server-side ranking function. Current student policies do not permit reading every affiliate’s commission records.",
      community: "No community posts, groups or messaging table is configured yet.",
      "create-new-id": "New affiliate IDs must be generated and approved through a secure server-side workflow. This action is not enabled yet.",
      "my-managers": "No manager assignment table or student-readable manager records are configured yet.",
      "bank-kyc": "Bank, PAN, Aadhaar or identity documents are not collected in this dashboard. Any future KYC process must use a secure, adult-assisted and compliant provider.",
      freelance: "No freelance projects or client-order table is connected yet.",
      "withdrawal-request": "The current payout table is read-only for students. A secure withdrawal-request workflow and admin review process must be created before enabling submission.",
      "job-section": "No verified job listings table is connected yet.",
      "marketing-material": "No admin-managed marketing assets table is connected yet."
    };
    return card(`<h2>${escapeHTML(title)}</h2>${notice(info[page] || "This feature is not configured yet.")}`);
  } 
    // ==========================================
  // GROW UP SKILL - ADDITIONAL STUDENT SECTIONS
  // ==========================================

  
  function gusTable(headers, rows) {
    return `
      <div style="overflow-x:auto">
        <table style="width:100%;border-collapse:collapse">
          <thead>
            <tr>${headers.map(h => `<th>${escapeHTML(h)}</th>`).join("")}</tr>
          </thead>
          <tbody>
            ${rows.length
              ? rows.join("")
              : `<tr><td colspan="${headers.length}">No records found.</td></tr>`
            }
          </tbody>
        </table>
      </div>
    `;
  }

  // MY PROFILE
  async function gusMyProfileView() {
    const { data, error } = await db
      .from("profiles")
      .select("full_name")
      .eq("id", currentUser.id)
      .maybeSingle();

    if (error) throw error;

    return `
      ${gusHeading("My Profile", "Your GROW UP SKILL account")}

      <div class="content-card">
        <div class="profile-banner">
          <div class="profile-main">
            <div class="profile-large-avatar">
              ${escapeHTML(initials(data?.full_name || studentName()))}
            </div>
            <div>
              <h2>${escapeHTML(data?.full_name || studentName())}</h2>
              <p>${escapeHTML(currentUser.email || "")}</p>
            </div>
          </div>
        </div>

        <div style="margin-top:20px">
          <div class="info-row">
            <span>Full Name</span>
            <strong>${escapeHTML(data?.full_name || "—")}</strong>
          </div>
          <div class="info-row">
            <span>Email</span>
            <strong>${escapeHTML(currentUser.email || "—")}</strong>
          </div>
          <div class="info-row">
            <span>Account ID</span>
            <strong>${escapeHTML(currentUser.id)}</strong>
          </div>
        </div>
      </div>
    `;
  }

  // MY TEAM - OWN REFERRAL RECORDS ONLY
  async function gusMyTeamView() {
    const { data, error } = await db
      .from("affiliate_referrals")
      .select("id,referral_code,created_at")
      .eq("affiliate_user_id", currentUser.id)
      .order("created_at", { ascending: false });

    if (error) throw error;

    const rows = (data || []).map((item, index) => `
      <tr>
        <td>${index + 1}</td>
        <td>${escapeHTML(item.referral_code || "—")}</td>
        <td>${gusDate(item.created_at)}</td>
      </tr>
    `);

    return `
      ${gusHeading("My Team", "Your referral overview")}

      <div class="stats-grid">
        <div class="stat-card blue">
          <span>Total Referral Records</span>
          <strong>${(data || []).length}</strong>
        </div>
      </div>

      <div class="content-card" style="margin-top:18px">
        <h2>Referral History</h2>
        ${gusTable(["#", "Referral Code", "Date"], rows)}
      </div>
    `;
  }

  // ROYALTY / INDUSTRY COMMISSIONS
  async function gusCommissionView(title) {
    const { data, error } = await db
      .from("affiliate_commissions")
      .select("id,sale_amount,commission_amount,status,created_at")
      .eq("affiliate_user_id", currentUser.id)
      .order("created_at", { ascending: false });

    if (error) throw error;

    const records = data || [];

    const total = records.reduce(
      (sum, row) => sum + Number(row.commission_amount || 0),
      0
    );

    const approved = records
      .filter(row =>
        ["approved", "paid"].includes(
          String(row.status || "").toLowerCase()
        )
      )
      .reduce(
        (sum, row) => sum + Number(row.commission_amount || 0),
        0
      );

    const rows = records.map(row => `
      <tr>
        <td>${gusDate(row.created_at)}</td>
        <td>${gusMoney(row.sale_amount)}</td>
        <td>${gusMoney(row.commission_amount)}</td>
        <td>${escapeHTML(row.status || "—")}</td>
      </tr>
    `);

    return `
      ${gusHeading(title, "Your recorded affiliate commissions")}

      <div class="stats-grid">
        <div class="stat-card blue">
          <span>Total Recorded Commission</span>
          <strong>${gusMoney(total)}</strong>
        </div>

        <div class="stat-card gold">
          <span>Approved / Paid</span>
          <strong>${gusMoney(approved)}</strong>
        </div>
      </div>

      <div class="content-card" style="margin-top:18px">
        <h2>Commission History</h2>
        ${gusTable(
          ["Date", "Sale Amount", "Commission", "Status"],
          rows
        )}
      </div>
    `;
  }

  // PAYOUT HISTORY - READ ONLY
  async function gusPayoutView() {
    const { data, error } = await db
      .from("affiliate_payouts")
      .select("id,amount,status,created_at,paid_at")
      .eq("affiliate_user_id", currentUser.id)
      .order("created_at", { ascending: false });

    if (error) throw error;

    const rows = (data || []).map(row => `
      <tr>
        <td>${gusDate(row.created_at)}</td>
        <td>${gusMoney(row.amount)}</td>
        <td>${escapeHTML(row.status || "—")}</td>
        <td>${gusDate(row.paid_at)}</td>
      </tr>
    `);

    return `
      ${gusHeading("Payout", "Your payout history")}

      <div class="content-card">
        <h2>Payout Records</h2>
        ${gusTable(
          ["Request Date", "Amount", "Status", "Paid Date"],
          rows
        )}
      </div>
    `;
  }

  // TRANSACTION HISTORY
  async function gusTransactionView() {
    const [commissionResult, payoutResult] = await Promise.all([
      db.from("affiliate_commissions")
        .select("id,commission_amount,status,created_at")
        .eq("affiliate_user_id", currentUser.id),

      db.from("affiliate_payouts")
        .select("id,amount,status,created_at")
        .eq("affiliate_user_id", currentUser.id)
    ]);

    if (commissionResult.error) throw commissionResult.error;
    if (payoutResult.error) throw payoutResult.error;

    const transactions = [
      ...(commissionResult.data || []).map(row => ({
        date: row.created_at,
        type: "Affiliate Commission",
        amount: row.commission_amount,
        status: row.status
      })),

      ...(payoutResult.data || []).map(row => ({
        date: row.created_at,
        type: "Payout",
        amount: row.amount,
        status: row.status
      }))
    ].sort((a, b) => new Date(b.date) - new Date(a.date));

    const rows = transactions.map(row => `
      <tr>
        <td>${gusDate(row.date)}</td>
        <td>${escapeHTML(row.type)}</td>
        <td>${gusMoney(row.amount)}</td>
        <td>${escapeHTML(row.status || "—")}</td>
      </tr>
    `);

    return `
      ${gusHeading("Transaction", "Your account transaction history")}

      <div class="content-card">
        ${gusTable(
          ["Date", "Type", "Amount", "Status"],
          rows
        )}
      </div>
    `;
  }

  // SECURITY
  function gusSecurityView() {
    return `
      ${gusHeading("Security", "Your account security")}

      <div class="content-card">
        <h2>Change Password</h2>

        <form id="gusPasswordForm">
          <label>New Password</label>
          <input
            type="password"
            id="gusNewPassword"
            minlength="8"
            autocomplete="new-password"
            required
          >

          <label style="display:block;margin-top:14px">
            Confirm Password
          </label>
          <input
            type="password"
            id="gusConfirmPassword"
            minlength="8"
            autocomplete="new-password"
            required
          >

          <button class="primary-action" type="submit" style="margin-top:15px">
            Update Password
          </button>

          <p id="gusPasswordMessage" aria-live="polite"></p>
        </form>
      </div>
    `;
  }

  // SECTIONS NOT YET CONNECTED TO VERIFIED WORKFLOWS
  function gusPendingSection(title, description) {
    return `
      ${gusHeading(title, "GROW UP SKILL Student Portal")}

      <div class="content-card">
        <h2>${escapeHTML(title)}</h2>
        <p>${escapeHTML(description)}</p>

        <div class="notice">
          This section is awaiting its verified database and admin workflow.
          No demo balance, fake payment, or unverified status is displayed.
        </div>
      </div>
    `;
  }
   async function upgradePlanView() {
    const host = $("pageView");

    host.innerHTML = `
      <div class="page-heading">
        <h1>Upgrade Plan</h1>
        <p>Choose a package and submit your manual payment reference for verification.</p>
      </div>
      <div class="content-card">Loading available packages...</div>
    `;

    const {
      data: packages,
      error
    } = await db
      .from("gus_packages")
      .select("id,name,display_name,price")
      .eq("is_active", true)
      .order("price", { ascending: true });

    if (error) {
      host.innerHTML = `
        <div class="content-card">
          <h2>Packages load नहीं हुए</h2>
          <p>${escapeHTML(error.message)}</p>
        </div>
      `;
      return;
    }

    const available = (packages || []).filter(
      item => item.price !== null && Number(item.price) > 0
    );

    const {
      data: requests,
      error: reqError
    } = await db
      .from("package_payment_requests")
      .select("id,amount_submitted,payment_method,transaction_reference,status,created_at,admin_note")
      .eq("user_id", currentUser.id)
      .order("created_at", { ascending: false })
      .limit(10);

    host.innerHTML = `
      <div class="page-heading">
        <h1>Upgrade Plan</h1>
        <p>Package purchase requests are manually checked by the GROW UP SKILL team.</p>
      </div>

      <div class="content-card">
        <h2>Available Packages</h2>

        ${available.length ? `
          <form id="gusPaymentForm">
            <label for="gusPackage">Select package</label>

            <select id="gusPackage" required
              style="width:100%;padding:12px;margin:8px 0 14px;border-radius:8px">
              <option value="">Choose a package</option>
              ${available.map(item => `
                <option value="${escapeHTML(item.id)}" data-price="${Number(item.price)}">
                  ${escapeHTML(item.display_name || item.name)} — ₹${Number(item.price).toLocaleString("en-IN")}
                </option>
              `).join("")}
            </select>

            <p id="gusSelectedPrice">Select a package to view its amount.</p>

            <label for="gusPayMethod">Payment method</label>
            <select id="gusPayMethod" required
              style="width:100%;padding:12px;margin:8px 0 14px;border-radius:8px">
              <option value="UPI">UPI</option>
              <option value="Bank Transfer">Bank Transfer</option>
            </select>

            <label for="gusTxnRef">Transaction reference / UTR</label>
            <input id="gusTxnRef" required maxlength="100"
              autocomplete="off"
              placeholder="Enter transaction reference"
              style="width:100%;padding:12px;margin:8px 0 14px;border-radius:8px">

            <label for="gusReferralCode">Referral code (optional)</label>
            <input id="gusReferralCode" maxlength="24"
              placeholder="Enter referrer's code, if any"
              style="width:100%;padding:12px;margin:8px 0 14px;border-radius:8px">

            <p class="notice">
              Submit only after making a payment through the official payment instructions provided by the platform.
              Never enter a UPI PIN, OTP, password or card details here.
              A reference submission is not proof of payment.
            </p>

            <button class="primary-action" type="submit" id="gusSubmitPayment">
              Submit for verification
            </button>

            <p id="gusPaymentMessage" aria-live="polite"></p>
          </form>
        ` : `
          <div class="notice">
            Paid package prices are not published yet. Please check again later.
          </div>
        `}
      </div>

      <div class="content-card">
        <h2>Your Payment Requests</h2>

        ${
          reqError
            ? `<p>${escapeHTML(reqError.message)}</p>`
            : (requests || []).length
              ? `
                <div style="overflow-x:auto">
                  <table style="width:100%;border-collapse:collapse">
                    <thead>
                      <tr>
                        <th>Package amount</th>
                        <th>Method</th>
                        <th>Reference</th>
                        <th>Status</th>
                        <th>Date</th>
                        <th>Admin note</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${requests.map(item => `
                        <tr>
                          <td>₹${Number(item.amount_submitted).toLocaleString("en-IN")}</td>
                          <td>${escapeHTML(item.payment_method)}</td>
                          <td>${escapeHTML(item.transaction_reference)}</td>
                          <td>${escapeHTML(item.status)}</td>
                          <td>${new Date(item.created_at).toLocaleDateString()}</td>
                          <td>${escapeHTML(item.admin_note || "—")}</td>
                        </tr>
                      `).join("")}
                    </tbody>
                  </table>
                </div>
              `
              : "<p>No payment requests yet.</p>"
        }
      </div>
    `;

    const select = $("gusPackage");
    const price = $("gusSelectedPrice");

    select?.addEventListener("change", () => {
      const option = select.selectedOptions[0];

      price.textContent = option?.dataset.price
        ? `Amount to pay: ₹${Number(option.dataset.price).toLocaleString("en-IN")}`
        : "Select a package to view its amount.";
    });

    $("gusPaymentForm")?.addEventListener("submit", async event => {
      event.preventDefault();

      const button = $("gusSubmitPayment");
      const message = $("gusPaymentMessage");

      button.disabled = true;
      message.textContent = "Submitting...";

      try {
        const packageId = select.value;
        const option = select.selectedOptions[0];
        const amount = Number(option?.dataset.price);
        const method = $("gusPayMethod").value;
        const reference = $("gusTxnRef").value.trim();
        const referral = $("gusReferralCode").value.trim().toUpperCase();

        if (!packageId || !Number.isFinite(amount) || amount <= 0 || !reference) {
          throw new Error("Please complete all required fields.");
        }

        if (referral) {
          const claim = await db.rpc("claim_gus_referral_code", {
            p_code: referral
          });

          if (claim.error) throw claim.error;
        }

        const { error: insertError } = await db
          .from("package_payment_requests")
          .insert({
            user_id: currentUser.id,
            package_id: packageId,
            amount_submitted: amount,
            payment_method: method,
            transaction_reference: reference,
            status: "pending"
          });

        if (insertError) throw insertError;

        message.textContent =
          "Request submitted. It will remain pending until an admin verifies the payment.";

        $("gusPaymentForm").reset();
        price.textContent = "Select a package to view its amount.";

        setTimeout(() => upgradePlanView(), 700);

      } catch (error) {
        message.textContent = error.message || "Could not submit request.";
      } finally {
        button.disabled = false;
      }
    });
  }

  async function affiliateLinkView() {
    const host = $("pageView");

    host.innerHTML = `
      <div class="content-card">Loading your referral link...</div>
    `;

    const { data: code, error } = await db.rpc(
      "get_or_create_gus_referral_code"
    );

    if (error) {
      host.innerHTML = `
        <div class="content-card">
          <h2>Referral link unavailable</h2>
          <p>${escapeHTML(error.message)}</p>
          <p>Admin must apply the latest referral SQL migration first.</p>
        </div>
      `;
      return;
    }

    const url = new URL("signup.html", location.href);
    url.searchParams.set("ref", code);

    host.innerHTML = `
      <div class="page-heading">
        <h1>Affiliate Link</h1>
        <p>
          Share your personal referral link. Commission is recorded only after
          an eligible paid package purchase is verified.
        </p>
      </div>

      <div class="content-card">
        <h2>Your referral code</h2>

        <p style="font-size:24px;font-weight:800;letter-spacing:2px;color:#a97820">
          ${escapeHTML(code)}
        </p>

        <label for="gusReferralUrl">Your referral link</label>

        <input id="gusReferralUrl" readonly
          value="${escapeHTML(url.href)}"
          style="width:100%;padding:12px;margin:8px 0;border-radius:8px">

        <button type="button" class="primary-action" id="gusCopyReferral">
          Copy referral link
        </button>

        <p id="gusCopyMessage" aria-live="polite"></p>

        <div class="notice">
          Sharing a link does not guarantee a sale or income.
          The referral is attributed when a new student uses the code
          during package purchase and the payment is verified.
        </div>
      </div>
    `;

    $("gusCopyReferral").addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(url.href);
        $("gusCopyMessage").textContent = "Link copied.";
      } catch (error) {
        $("gusReferralUrl").select();
        $("gusCopyMessage").textContent = "Please copy the selected link.";
      }
    });
  }
    // ==========================================
  // GROW UP SKILL — STUDENT DASHBOARD MODULES
  // ==========================================

  const gusMoney = value =>
    "₹" + Number(value || 0).toLocaleString("en-IN", {
      maximumFractionDigits: 2
    });

  const gusDate = value =>
    value
      ? new Date(value).toLocaleDateString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric"
        })
      : "—";

  function gusPageHeading(title, description) {
    return `
      <div class="page-heading">
        <h1>${escapeHTML(title)}</h1>
        <p>${escapeHTML(description)}</p>
      </div>
    `;
  }

  function gusNotice(message) {
    return `
      <div class="content-card">
        <div class="notice">${escapeHTML(message)}</div>
      </div>
    `;
  }

  // MY PROFILE
  async function gusProfileView() {
    const host = $("pageView");

    host.innerHTML = `
      ${gusPageHeading("My Profile", "Manage your student profile")}
      <div class="content-card">Loading profile...</div>
    `;

    const { data, error } = await db
      .from("profiles")
      .select("full_name")
      .eq("id", currentUser.id)
      .maybeSingle();

    if (error) throw error;

    host.innerHTML = `
      ${gusPageHeading("My Profile", "Your GROW UP SKILL account details")}

      <div class="content-card">
        <div class="profile-banner">
          <div class="profile-main">
            <div class="profile-large-avatar">
              ${escapeHTML(initials(data?.full_name || studentName()))}
            </div>
            <div>
              <h2>${escapeHTML(data?.full_name || studentName())}</h2>
              <p>${escapeHTML(currentUser.email || "")}</p>
            </div>
          </div>
        </div>

        <form id="gusProfileForm" style="margin-top:22px">
          <label for="gusFullName">Full Name</label>
          <input
            id="gusFullName"
            name="full_name"
            value="${escapeHTML(data?.full_name || "")}"
            required
            maxlength="100"
          >

          <div style="margin-top:14px">
            <label>Email Address</label>
            <input value="${escapeHTML(currentUser.email || "")}" disabled>
          </div>

          <button type="submit" class="primary-action" style="margin-top:18px">
            Save Profile
          </button>

          <p id="gusProfileMessage" aria-live="polite"></p>
        </form>
      </div>
    `;

    $("gusProfileForm").addEventListener("submit", async event => {
      event.preventDefault();

      const button = event.currentTarget.querySelector("button");
      const message = $("gusProfileMessage");
      const fullName = $("gusFullName").value.trim();

      if (!fullName) {
        message.textContent = "Please enter your name.";
        return;
      }

      button.disabled = true;
      message.textContent = "Saving...";

      try {
        const { error: updateError } = await db
          .from("profiles")
          .update({ full_name: fullName })
          .eq("id", currentUser.id);

        if (updateError) throw updateError;

        currentProfile = { full_name: fullName };
        setUserIdentity();

        message.textContent = "Profile updated successfully.";
      } catch (err) {
        message.textContent = err.message || "Profile update failed.";
      } finally {
        button.disabled = false;
      }
    });
  }

  // MY TEAM
  async function gusTeamView() {
    const host = $("pageView");

    host.innerHTML = `
      ${gusPageHeading("My Team", "Students referred through your affiliate link")}
      <div class="content-card">Loading team data...</div>
    `;

    const { data, error } = await db
      .from("affiliate_referrals")
      .select("id, referral_code, created_at")
      .eq("affiliate_user_id", currentUser.id)
      .order("created_at", { ascending: false });

    if (error) throw error;

    const rows = data || [];

    host.innerHTML = `
      ${gusPageHeading("My Team", "Your referral overview")}

      <div class="stats-grid">
        <div class="stat-card blue">
          <span>Total Referrals</span>
          <strong>${rows.length}</strong>
        </div>
      </div>

      <div class="content-card" style="margin-top:18px">
        <h2>Referral History</h2>

        ${
          rows.length
            ? `
              <div class="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Referral Code</th>
                      <th>Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${rows.map((row, index) => `
                      <tr>
                        <td>${index + 1}</td>
                        <td>${escapeHTML(row.referral_code || "—")}</td>
                        <td>${gusDate(row.created_at)}</td>
                      </tr>
                    `).join("")}
                  </tbody>
                </table>
              </div>
            `
            : `<p>No referral records found yet.</p>`
        }
      </div>
    `;
  }

  // ROYALTY / INDUSTRY INCOME
  async function gusCommissionView(title) {
    const host = $("pageView");

    host.innerHTML = `
      ${gusPageHeading(title, "Your recorded affiliate commissions")}
      <div class="content-card">Loading commission records...</div>
    `;

    const { data, error } = await db
      .from("affiliate_commissions")
      .select("id, sale_amount, commission_amount, status, created_at")
      .eq("affiliate_user_id", currentUser.id)
      .order("created_at", { ascending: false });

    if (error) throw error;

    const rows = data || [];

    const total = rows.reduce(
      (sum, row) => sum + Number(row.commission_amount || 0),
      0
    );

    const approved = rows
      .filter(row => ["approved", "paid"].includes(
        String(row.status || "").toLowerCase()
      ))
      .reduce(
        (sum, row) => sum + Number(row.commission_amount || 0),
        0
      );

    host.innerHTML = `
      ${gusPageHeading(title, "Commission records available to your account")}

      <div class="stats-grid">
        <div class="stat-card blue">
          <span>Total Recorded Commission</span>
          <strong>${gusMoney(total)}</strong>
        </div>

        <div class="stat-card gold">
          <span>Approved / Paid Commission</span>
          <strong>${gusMoney(approved)}</strong>
        </div>
      </div>

      <div class="content-card" style="margin-top:18px">
        <h2>Commission History</h2>

        ${
          rows.length
            ? `
              <div class="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Sale Amount</th>
                      <th>Commission</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${rows.map(row => `
                      <tr>
                        <td>${gusDate(row.created_at)}</td>
                        <td>${gusMoney(row.sale_amount)}</td>
                        <td>${gusMoney(row.commission_amount)}</td>
                        <td>${escapeHTML(row.status || "Pending")}</td>
                      </tr>
                    `).join("")}
                  </tbody>
                </table>
              </div>
            `
            : `<p>No commission records found.</p>`
        }
      </div>
    `;
  }

  // PAYOUT HISTORY
  async function gusPayoutView() {
    const host = $("pageView");

    host.innerHTML = `
      ${gusPageHeading("Payout", "Your payout request history")}
      <div class="content-card">Loading payout history...</div>
    `;

    const { data, error } = await db
      .from("affiliate_payouts")
      .select("id, amount, status, payout_reference, admin_note, created_at, paid_at")
      .eq("affiliate_user_id", currentUser.id)
      .order("created_at", { ascending: false });

    if (error) throw error;

    const rows = data || [];

    host.innerHTML = `
      ${gusPageHeading("Payout", "Payout records available in your account")}

      <div class="content-card">
        <h2>Payout History</h2>

        ${
          rows.length
            ? `
              <div class="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Amount</th>
                      <th>Status</th>
                      <th>Paid Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${rows.map(row => `
                      <tr>
                        <td>${gusDate(row.created_at)}</td>
                        <td>${gusMoney(row.amount)}</td>
                        <td>${escapeHTML(row.status || "—")}</td>
                        <td>${gusDate(row.paid_at)}</td>
                      </tr>
                    `).join("")}
                  </tbody>
                </table>
              </div>
            `
            : `<p>No payout records found.</p>`
        }
      </div>
    `;
  }

  // TRANSACTION HISTORY
  async function gusTransactionView() {
    const host = $("pageView");

    host.innerHTML = `
      ${gusPageHeading("Transaction", "Your affiliate transaction records")}
      <div class="content-card">Loading transactions...</div>
    `;

    const [commissionResult, payoutResult] = await Promise.all([
      db
        .from("affiliate_commissions")
        .select("id, commission_amount, status, created_at")
        .eq("affiliate_user_id", currentUser.id),

      db
        .from("affiliate_payouts")
        .select("id, amount, status, created_at")
        .eq("affiliate_user_id", currentUser.id)
    ]);

    if (commissionResult.error) throw commissionResult.error;
    if (payoutResult.error) throw payoutResult.error;

    const transactions = [
      ...(commissionResult.data || []).map(row => ({
        date: row.created_at,
        type: "Affiliate Commission",
        amount: row.commission_amount,
        status: row.status
      })),

      ...(payoutResult.data || []).map(row => ({
        date: row.created_at,
        type: "Payout",
        amount: row.amount,
        status: row.status
      }))
    ].sort((a, b) => new Date(b.date) - new Date(a.date));

    host.innerHTML = `
      ${gusPageHeading("Transaction", "Affiliate commission and payout history")}

      <div class="content-card">
        ${
          transactions.length
            ? `
              <div class="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Type</th>
                      <th>Amount</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${transactions.map(row => `
                      <tr>
                        <td>${gusDate(row.date)}</td>
                        <td>${escapeHTML(row.type)}</td>
                        <td>${gusMoney(row.amount)}</td>
                        <td>${escapeHTML(row.status || "—")}</td>
                      </tr>
                    `).join("")}
                  </tbody>
                </table>
              </div>
            `
            : `<p>No transaction records found.</p>`
        }
      </div>
    `;
  }

  // CERTIFICATES
  async function gusCertificateView() {
    const host = $("pageView");

    host.innerHTML = `
      ${gusPageHeading("Certificate", "Your issued course certificates")}
      <div class="content-card">Loading certificates...</div>
    `;

    const { data, error } = await db
      .from("certificates")
      .select("id, course_id, certificate_number, issued_at")
      .eq("user_id", currentUser.id)
      .order("issued_at", { ascending: false });

    if (error) throw error;

    const rows = data || [];

    host.innerHTML = `
      ${gusPageHeading("Certificate", "Your GROW UP SKILL certificates")}

      <div class="content-card">
        <h2>Issued Certificates: ${rows.length}</h2>

        ${
          rows.length
            ? `
              <div class="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Certificate Number</th>
                      <th>Course ID</th>
                      <th>Issue Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${rows.map(row => `
                      <tr>
                        <td>${escapeHTML(row.certificate_number || "—")}</td>
                        <td>${escapeHTML(row.course_id || "—")}</td>
                        <td>${gusDate(row.issued_at)}</td>
                      </tr>
                    `).join("")}
                  </tbody>
                </table>
              </div>
            `
            : `<p>No certificate has been issued to your account yet.</p>`
        }
      </div>
    `;
  }

  // SECURITY
  function gusSecurityView() {
    const host = $("pageView");

    host.innerHTML = `
      ${gusPageHeading("Security", "Update your account password")}

      <div class="content-card">
        <h2>Change Password</h2>

        <form id="gusPasswordForm">
          <label for="gusNewPassword">New Password</label>
          <input
            id="gusNewPassword"
            type="password"
            minlength="8"
            autocomplete="new-password"
            required
          >

          <label for="gusConfirmPassword" style="display:block;margin-top:14px">
            Confirm New Password
          </label>
          <input
            id="gusConfirmPassword"
            type="password"
            minlength="8"
            autocomplete="new-password"
            required
          >

          <button type="submit" class="primary-action" style="margin-top:18px">
            Update Password
          </button>

          <p id="gusPasswordMessage" aria-live="polite"></p>
        </form>
      </div>
    `;

    $("gusPasswordForm").addEventListener("submit", async event => {
      event.preventDefault();

      const password = $("gusNewPassword").value;
      const confirm = $("gusConfirmPassword").value;
      const message = $("gusPasswordMessage");
      const button = event.currentTarget.querySelector("button");

      if (password.length < 8) {
        message.textContent = "Password must be at least 8 characters.";
        return;
      }

      if (password !== confirm) {
        message.textContent = "Passwords do not match.";
        return;
      }

      button.disabled = true;
      message.textContent = "Updating password...";

      try {
        const { error } = await db.auth.updateUser({ password });

        if (error) throw error;

        event.currentTarget.reset();
        message.textContent = "Password updated successfully.";
      } catch (err) {
        message.textContent = err.message || "Password update failed.";
      } finally {
        button.disabled = false;
      }
    });
  }

  // MODULES WITHOUT A VERIFIED DATABASE WORKFLOW
  function gusNotConfiguredView(title, message) {
    return `
      ${gusPageHeading(title, "GROW UP SKILL Student Portal")}

      <div class="content-card">
        <h2>${escapeHTML(title)}</h2>
        <p>${escapeHTML(message)}</p>

        <div class="notice">
          This section is not connected to a verified database workflow yet.
          No fake balance, payment, KYC approval, job or earning information
          will be displayed.
        </div>
      </div>
    `;
  }

  async function gusLeaderboardView() {
    return gusNotConfiguredView(
      "Leaderboard",
      "Leaderboard ranking will appear after a secure ranking system is configured."
    );
  }

  async function gusCommunityView() {
    return gusNotConfiguredView(
      "Community",
      "Official community links have not been configured yet."
    );
  }

  async function gusBankKycView() {
    return gusNotConfiguredView(
      "Bank & KYC",
      "Bank and KYC verification is not enabled yet. Do not share bank details, OTP, UPI PIN or identity documents in this dashboard."
    );
  }

  async function gusCreateIdView() {
    return gusNotConfiguredView(
      "Create a New ID",
      "New account creation and ID approval need a separate verified admin workflow."
    );
  }

  async function gusManagersView() {
    return gusNotConfiguredView(
      "My Managers",
      "Manager assignments are not available in the current database setup."
    );
  }

  async function gusWithdrawalView() {
    return gusNotConfiguredView(
      "Withdrawal Request",
      "Withdrawal request submission will be enabled after the payout eligibility and verification workflow is configured."
    );
  }

  async function gusCareerView(title) {
    return gusNotConfiguredView(
      title,
      "This section's listings and application workflow have not been configured yet."
    );
  }

  async function gusMarketingView() {
    return gusNotConfiguredView(
      "Marketing Material",
      "Approved marketing files and shareable resources will appear here after they are added by the admin."
    );
  }

  async function renderPage(page) {
    const title = getPageTitle(page);
    const host = $("pageView");
    $("breadcrumbTitle").textContent = title;
    document.title = `${title} | GROW UP SKILL`;
    renderNavigation(page);
    host.innerHTML = `<div class="content-card"><p>Loading ${escapeHTML(title)}...</p></div>`;

    const dedicatedViews = {
      "affiliate-dashboard": dashboardView,
      "trainings": coursesView,
      "my-courses": coursesView,
      "my-profile": gusMyProfileView,
      "certificate": gusCertificateView,
      "affiliate-link": affiliateLinkView,
      "my-team": gusMyTeamView,
      "royalty-income": () => gusCommissionView("Royalty Income"),
      "industry-earning": () => gusCommissionView("Industry Earning"),
      "my-plan": planView,
      "upgrade-plan": upgradePlanView,
      "security": gusSecurityView,
      "payout": gusPayoutView,
      "transaction": gusTransactionView
    };

    try {
      
const view = dedicatedViews[page];
const html = view
  ? await view()
  : await moduleView(page, title);

// Dashboard views that render directly into #pageView
// should not be overwritten with an empty message.
if (html !== undefined && html !== null) {
  host.innerHTML = html;
}


      // Attach password update behavior only after the security form is rendered.
      const passwordForm = $("gusPasswordForm");
      if (passwordForm) {
        passwordForm.addEventListener("submit", async event => {
          event.preventDefault();
          const password = $("gusNewPassword")?.value || "";
          const confirm = $("gusConfirmPassword")?.value || "";
          const message = $("gusPasswordMessage");
          const button = passwordForm.querySelector("button");
          if (password.length < 8) {
            message.textContent = "Password must be at least 8 characters.";
            return;
          }
          if (password !== confirm) {
            message.textContent = "Passwords do not match.";
            return;
          }
          button.disabled = true;
          message.textContent = "Updating password...";
          try {
            const { error } = await db.auth.updateUser({ password });
            if (error) throw error;
            passwordForm.reset();
            message.textContent = "Password updated successfully.";
          } catch (error) {
            message.textContent = error.message || "Password update failed.";
          } finally {
            button.disabled = false;
          }
        });
      }

      const resetButton = $("gusSendPasswordReset");
      if (resetButton) {
        resetButton.addEventListener("click", async () => {
          const message = $("gusSecurityMessage");
          resetButton.disabled = true;
          message.textContent = "Sending password reset email...";
          try {
            const { error } = await db.auth.resetPasswordForEmail(currentUser.email, {
              redirectTo: new URL("login.html", location.href).href
            });
            if (error) throw error;
            message.textContent = "Password reset email sent. Check your inbox.";
          } catch (error) {
            message.textContent = error.message || "Could not send reset email.";
          } finally {
            resetButton.disabled = false;
          }
        });
      }
    } catch (error) {
      console.error("Dashboard Render Error:", error);
      host.innerHTML = `
        <div class="content-card" role="alert">
          <h2>${escapeHTML(title)} load नहीं हुआ</h2>
          <p>${escapeHTML(error.message || "Unknown error")}</p>
          <button class="primary-action" id="gusRetryPage" type="button">Retry</button>
        </div>`;
      $("gusRetryPage")?.addEventListener("click", () => renderPage(page));
    }
  }

  function setupSidebar() {
    const sidebar = $("sidebar");
    const overlay = $("sidebarOverlay");
    const menuToggle = $("menuToggle");
    const dashboardNav = $("dashboardNav");

    if (!sidebar || !overlay || !menuToggle || !dashboardNav) {
      console.error("Sidebar elements not found in dashboard HTML.");
      return;
    }

    function closeSidebar() {
      sidebar.classList.remove("show");
      overlay.classList.remove("show");
    }

    menuToggle.addEventListener("click", () => {
      sidebar.classList.toggle("show");
      overlay.classList.toggle("show");
    });

    overlay.addEventListener("click", closeSidebar);

    dashboardNav.addEventListener("click", event => {
      if (event.target.closest("a")) {
        closeSidebar();
      }
    });

    window.addEventListener("resize", () => {
      if (window.innerWidth > 760) {
        closeSidebar();
      }
    });
  }

  function setupLogout() {
    const selectors = [
      "#gusLogoutBtn",
      "#logoutBtn",
      "#logoutButton",
      "#signOutBtn",
      "#signoutBtn",
      "[data-logout]",
      ".logout-btn"
    ];

    const buttons = document.querySelectorAll(selectors.join(","));

    buttons.forEach(button => {
      if (button.dataset.logoutBound === "true") return;

      button.dataset.logoutBound = "true";

      button.addEventListener("click", async event => {
        event.preventDefault();

        button.disabled = true;
        const originalText = button.textContent;

        button.textContent = "Logging out...";

        try {
          const { error } = await db.auth.signOut();

          if (error) throw error;

          location.replace("login.html");

        } catch (error) {
          console.error("Logout error:", error);

          alert("Logout नहीं हो पाया: " + (error.message || "Unknown error"));

          button.disabled = false;
          button.textContent = originalText;
        }
      });
    });

    if (!buttons.length) {
      console.warn("Logout button not found.");
    }
  }

  async function init() {
    if (!db) {
      $("pageView").innerHTML =
        '<div class="content-card">Supabase configuration load नहीं हुई। कृपया script order जाँचें।</div>';
      return;
    }

    try {
      const { data, error } = await db.auth.getUser();

      if (error || !data.user) {
        location.replace("login.html");
        return;
      }

      currentUser = data.user;

      await loadAccountData();

      const page = getCurrentPage();

      await renderPage(page);

      setupSidebar();
      setupLogout();

    } catch (error) {
      console.error("Dashboard error:", error);

      $("pageView").innerHTML = `
        <div class="content-card">
          <h2>Dashboard load नहीं हो पाया</h2>
          <p>${escapeHTML(error.message || "Unknown error")}</p>
          <p>Browser Console में error देखें या मुझे उसका screenshot भेजें।</p>
        </div>
      `;
    }
  }

  init();
})();
