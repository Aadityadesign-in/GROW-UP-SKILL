
(() => {
  "use strict";

  const db = window.gusSupabase;
  const form = document.getElementById("adminLoginForm");
  const button = document.getElementById("adminLoginButton");
  const message = document.getElementById("adminLoginMessage");

  if (!db || !form) {
    if (message) message.textContent = "Supabase configuration missing.";
    return;
  }

  function showMessage(text, isError = false) {
    message.textContent = text;
    message.style.color = isError ? "#ff8585" : "#f2c66d";
  }

  // Already logged-in admin can open the panel directly.
  async function checkExistingAdmin() {
    const { data, error } = await db.auth.getUser();

    if (error || !data.user) return;

    const { data: allowed, error: adminError } =
      await db.rpc("is_gus_admin");

    if (!adminError && allowed === true) {
      window.location.replace("admin.html");
    }
  }

  checkExistingAdmin();

  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    const email = document.getElementById("adminEmail")
      .value.trim().toLowerCase();

    const password = document.getElementById("adminPassword").value;

    button.disabled = true;
    button.textContent = "Checking Admin Access...";
    showMessage("Verifying your account...");

    try {
      // Sign in with Supabase Auth
      const { data, error } = await db.auth.signInWithPassword({
        email,
        password
      });

      if (error) throw error;
      if (!data.user) throw new Error("Login session not found.");

      // Verify admin permission from the database
      const { data: allowed, error: adminError } =
        await db.rpc("is_gus_admin");

      if (adminError) throw adminError;

      if (allowed !== true) {
        await db.auth.signOut();
        throw new Error("This account does not have Admin permission.");
      }

      showMessage("Admin verified. Opening dashboard...");

      window.location.replace("admin.html");

    } catch (error) {
      showMessage(error.message || "Admin login failed.", true);
      button.disabled = false;
      button.textContent = "Login to Admin Panel";
    }
  });
})();
