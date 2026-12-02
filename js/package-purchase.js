
/* GROW UP SKILL - PACKAGE CHECKOUT & PURCHASE REQUESTS */

(() => {
  const db = window.gusSupabase;

  const plansContainer = document.getElementById("dynamicPlans");
  const messageBox = document.getElementById("purchaseMessage");
  const requestsBox = document.getElementById("purchaseRequests");

  if (!db || !plansContainer) {
    console.error("Supabase or plans container not found.");
    return;
  }

  function showMessage(message, type = "info") {
    if (!messageBox) return;

    messageBox.textContent = message;
    messageBox.dataset.type = type;
  }

  function formatPrice(price) {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0
    }).format(Number(price));
  }

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[char]);
  }

  // Open checkout for selected package
  function goToCheckout(packageId) {
  if (!packageId) {
    showMessage("Package not found. Please try again.", "error");
    return;
  }

  window.location.href =
    "signup.html?package=" + encodeURIComponent(packageId);
}

  // Load packages
  async function loadPlans() {
    plansContainer.innerHTML = "<p>Loading plans...</p>";

    const { data, error } = await db
      .from("gus_packages")
      .select("id, name, display_name, price, thumbnail_url")
      .eq("is_active", true)
      .order("price", { ascending: true });

    if (error) {
      console.error(error);
      plansContainer.innerHTML =
        "<p>Plans could not be loaded. Please try again later.</p>";
      return;
    }

    if (!data || data.length === 0) {
      plansContainer.innerHTML = "<p>No active plans available.</p>";
      return;
    }

    plansContainer.innerHTML = data.map((plan, index) => {
      const packageName = plan.display_name || plan.name || "Learning Package";

      return `
        <article class="plan-card ${index === 2 ? "featured-plan" : ""}">

          ${index === 2 ? '<div class="popular-badge">POPULAR OPTION</div>' : ""}

          <a href="plans.html" class="gus-about-brand">
            <img
              src="${escapeHTML(plan.thumbnail_url || "assets/logo.jpg")}"
              alt="${escapeHTML(packageName)}"
              onerror="this.src='assets/logo.jpg'"
            >
          </a>

          <span class="plan-label">LEARNING PACKAGE</span>

          <h3>${escapeHTML(packageName)}</h3>

          <p class="plan-description">
            Explore the courses and learning access included in this package.
          </p>

          <div class="plan-price">
            ${formatPrice(plan.price)}
          </div>

          <button
            type="button"
            class="plan-button buy-plan-btn"
            data-package-id="${escapeHTML(plan.id)}"
          >
            Buy Now →
          </button>

        </article>
      `;
    }).join("");

    plansContainer.querySelectorAll(".buy-plan-btn").forEach(button => {
      button.addEventListener("click", () => {
        goToCheckout(button.dataset.packageId);
      });
    });
  }

  // Load logged-in user's purchase requests
  async function loadMyRequests() {
    if (!requestsBox) return;

    const { data: userData, error: userError } = await db.auth.getUser();

    if (userError || !userData?.user) {
      requestsBox.innerHTML = "";
      return;
    }

    const user = userData.user;

    const { data, error } = await db
      .from("gus_purchase_requests")
      .select(`
        id,
        amount,
        status,
        payment_status,
        transaction_reference,
        created_at,
        gus_packages(display_name, name)
      `)
      .eq("user_id", user.id)
.in("status", ["pending", "approved"])
.order("created_at", { ascending: false });

    if (error) {
      console.error(error);
      requestsBox.innerHTML = "<p>Could not load your requests.</p>";
      return;
    }

    if (!data || data.length === 0) {
      requestsBox.innerHTML = "";
      return;
    }

    requestsBox.innerHTML = `
      <h3>My Purchase Requests</h3>

      ${data.map(request => {
        const packageName =
          request.gus_packages?.display_name ||
          request.gus_packages?.name ||
          "Package";

        return `
          <div class="purchase-request-item">

            <strong>${escapeHTML(packageName)}</strong>

            <span>${formatPrice(request.amount)}</span>

            <span>
              Request Status:
              ${escapeHTML(request.status || "pending")}
            </span>

            <span>
              Payment Status:
              ${escapeHTML(request.payment_status || "unpaid")}
            </span>

            <small>
              ${new Date(request.created_at).toLocaleDateString("en-IN")}
            </small>

          </div>
        `;
      }).join("")}
    `;
  }

  async function init() {
    await loadPlans();
    await loadMyRequests();
  }

  init();

})();
