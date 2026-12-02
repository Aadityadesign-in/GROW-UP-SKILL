
/* GROW UP SKILL - PLANS PAGE */

document.addEventListener("DOMContentLoaded", () => {

  // FAQ accordion
  document.querySelectorAll(".plan-faq-question").forEach(button => {
    button.addEventListener("click", () => {

      const currentItem = button.closest(".plan-faq-item");
      const wasOpen = currentItem.classList.contains("active");

      document.querySelectorAll(".plan-faq-item").forEach(item => {
        item.classList.remove("active");

        const span = item.querySelector(".plan-faq-question span");
        if (span) span.textContent = "+";
      });

      if (!wasOpen) {
        currentItem.classList.add("active");

        const span = button.querySelector("span");
        if (span) span.textContent = "−";
      }

    });
  });

  // Load packages from Supabase
  loadPlans();

});


// Redirect selected package to checkout
function goToCheckout(packageId) {

  if (!packageId) {
    alert("Package not found. Please try again.");
    return;
  }

  window.location.href =
    "checkout.html?package=" + encodeURIComponent(packageId);

}


// Load packages
async function loadPlans() {

  const plansContainer = document.getElementById("dynamicPlans");

  if (!plansContainer) return;

  try {

    const db = window.gusSupabase;

    if (!db) {
      throw new Error("Supabase connection not found.");
    }

    const { data: packages, error } = await db
      .from("gus_packages")
      .select("*")
      .eq("is_active", true)
      .order("price", { ascending: true });

    if (error) throw error;

    if (!packages || packages.length === 0) {
      plansContainer.innerHTML =
        "<p>No learning packages are currently available.</p>";
      return;
    }

    plansContainer.innerHTML = packages.map(pkg => {

      const packageName =
        pkg.display_name || pkg.name || "Learning Package";

      const packagePrice = new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 0
      }).format(pkg.price);

      const imagePath =
        pkg.thumbnail_url ||
        "assets/packages/default-package.jpg";

      return `
        <div class="plan-card">

          <div class="plan-image">
            <img
              src="${escapeHTML(imagePath)}"
              alt="${escapeHTML(packageName)}"
              onerror="this.style.display='none'"
            >
          </div>

          <div class="plan-content">

            <h3>${escapeHTML(packageName)}</h3>

            <div class="plan-price">
              ${packagePrice}
            </div>

            <p>
              Explore the learning opportunities included
              in this package.
            </p>

            <button
              type="button"
              class="buy-btn"
              onclick="goToCheckout('${encodeURIComponent(pkg.id)}')">
              Buy Now →
            </button>

          </div>

        </div>
      `;

    }).join("");

  } catch (error) {

    console.error("Plans loading error:", error);

    plansContainer.innerHTML = `
      <p class="plans-error">
        Unable to load packages. Please refresh and try again.
      </p>
    `;

  }

}


// Escape text before inserting database values into HTML
function escapeHTML(value) {

  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);

}
