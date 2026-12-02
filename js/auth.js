
(() => {
  "use strict";

  const db = window.gusSupabase;

  if (!db) {
    console.error("Supabase client not found. Check script order.");
    return;
  }

  const $ = (id) => document.getElementById(id);
  const params = new URLSearchParams(window.location.search);

  // --------------------------------
  // PACKAGE REDIRECT
  // --------------------------------

  function getPackageId() {
    return (
      params.get("package") ||
      sessionStorage.getItem("gus_pending_package") ||
      ""
    ).trim();
  }

  const packageId = getPackageId();

  if (packageId) {
    sessionStorage.setItem("gus_pending_package", packageId);
  }

  function pageWithPackage(page) {
    const id = getPackageId();

    return id
      ? `${page}?package=${encodeURIComponent(id)}`
      : page;
  }

  function goToLogin() {
    window.location.replace(pageWithPackage("login.html"));
  }

  function goToCheckout() {
    const id = getPackageId();

    if (!id) {
      window.location.replace("plans.html");
      return;
    }

    sessionStorage.removeItem("gus_pending_package");

    window.location.replace(
      `checkout.html?package=${encodeURIComponent(id)}`
    );
  }

  // --------------------------------
  // MESSAGE
  // --------------------------------

  function showMessage(id, message, isError = false) {
    const element = $(id);
    if (!element) return;

    element.textContent = message;
    element.style.color = isError ? "#ff8585" : "#f2c66d";
  }

  // --------------------------------
  // REFERRAL CODE
  // --------------------------------

  const incomingReferral = params.get("ref");

  if (incomingReferral) {
    sessionStorage.setItem(
      "gus_pending_referral",
      incomingReferral.trim().toUpperCase()
    );
  }

  async function claimPendingReferral(user) {
    const code = sessionStorage.getItem("gus_pending_referral");

    if (!code || !user) return;

    const { data, error } = await db.rpc(
      "claim_gus_referral_code",
      { p_code: code }
    );

    if (error) {
      console.warn("Referral attribution:", error.message);
      return;
    }

    if (
      data === "attributed" ||
      data === "already_attributed"
    ) {
      sessionStorage.removeItem("gus_pending_referral");
    }
  }

  // --------------------------------
  // SIGNUP
  // --------------------------------

  const signupForm = $("gusSignupForm");

  if (signupForm) {
    signupForm.addEventListener("submit", async (event) => {
      event.preventDefault();

      const name = $("gusFullName").value.trim();
      const email = $("gusSignupEmail").value.trim().toLowerCase();
      const password = $("gusSignupPassword").value;
      const confirmPassword = $("gusConfirmPassword").value;
      const button = $("gusSignupButton");

      if (name.length < 2) {
        showMessage("gusSignupMessage", "Please enter your full name.", true);
        return;
      }

      if (password.length < 8) {
        showMessage(
          "gusSignupMessage",
          "Password कम से कम 8 characters का रखें।",
          true
        );
        return;
      }

      if (password !== confirmPassword) {
        showMessage(
          "gusSignupMessage",
          "दोनों passwords एक जैसे नहीं हैं।",
          true
        );
        return;
      }

      button.disabled = true;
      button.textContent = "Creating account...";

      try {
        const referralCode =
          sessionStorage.getItem("gus_pending_referral") || null;

        const callbackUrl = new URL(
          "auth-callback.html",
          window.location.href
        );

        if (packageId) {
          callbackUrl.searchParams.set("package", packageId);
        }

        const { data, error } = await db.auth.signUp({
          email,
          password,
          options: {
            data: {
              full_name: name,
              referral_code: referralCode
            },
            emailRedirectTo: callbackUrl.href
          }
        });

        if (error) throw error;

        if (data.session && data.user) {
          await claimPendingReferral(data.user);

          // Signup session बंद करके user से login करवाएँ।
          await db.auth.signOut();

          showMessage(
            "gusSignupMessage",
            "Account बन गया है! अब login करें..."
          );

          setTimeout(goToLogin, 1000);
        } else {
          showMessage(
            "gusSignupMessage",
            "Account बन गया है! Email verification link खोलें। Verification के बाद login करें।"
          );

          button.disabled = false;
          button.textContent = "Create Account";
        }
      } catch (error) {
        showMessage(
          "gusSignupMessage",
          error.message || "Signup नहीं हो पाया। दोबारा कोशिश करें।",
          true
        );

        button.disabled = false;
        button.textContent = "Create Account";
      }
    });
  }

  // --------------------------------
  // LOGIN
  // --------------------------------

  const loginForm = $("gusLoginForm");

  if (loginForm) {
    loginForm.addEventListener("submit", async (event) => {
      event.preventDefault();

      const email = $("gusLoginEmail").value.trim().toLowerCase();
      const password = $("gusLoginPassword").value;
      const button = $("gusLoginButton");

      button.disabled = true;
      button.textContent = "Logging in...";

      try {
        const { data, error } = await db.auth.signInWithPassword({
          email,
          password
        });

        if (error) throw error;

        if (!data.session) {
          throw new Error("Login session नहीं बन पाया। दोबारा कोशिश करें।");
        }

        await claimPendingReferral(data.user);

        showMessage(
          "gusLoginMessage",
          "Login successful! Opening checkout..."
        );

        setTimeout(() => {
          if (getPackageId()) {
            goToCheckout();
          } else {
            window.location.replace("student-dashboard.html");
          }
        }, 700);

      } catch (error) {
        showMessage(
          "gusLoginMessage",
          error.message || "Login नहीं हो पाया।",
          true
        );

        button.disabled = false;
        button.textContent = "Login";
      }
    });
  }

  // --------------------------------
  // EMAIL VERIFICATION CALLBACK
  // --------------------------------

  if (window.location.pathname.endsWith("auth-callback.html")) {
    const message = $("gusCallbackMessage");

    db.auth.getSession().then(async ({ data, error }) => {
      if (error || !data.session) {
        if (message) {
          message.textContent =
            "Verification session नहीं मिली। Login करके दोबारा कोशिश करें।";
        }
        return;
      }

      try {
        await claimPendingReferral(data.session.user);

        // Verification के बाद भी user को login करना होगा।
        await db.auth.signOut();

        if (message) {
          message.textContent =
            "Email verified successfully! अब login करें...";
        }

        setTimeout(goToLogin, 1000);

      } catch (callbackError) {
        if (message) {
          message.textContent =
            callbackError.message || "Verification के बाद प्रक्रिया पूरी नहीं हुई।";
        }
      }
    });
  }

})();
