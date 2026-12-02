
(() => {
  const supabase = window.gusSupabase;

  if (!supabase) {
    window.location.replace("login.html");
    return;
  }

  async function protectDashboard() {
    const { data, error } = await supabase.auth.getUser();

    if (error || !data.user) {
      window.location.replace("login.html");
      return;
    }

    const user = data.user;

    // Student profile से नाम लाएँ
    const { data: profile } = await supabase
      .from("profiles")
      .select("full_name")
      .eq("id", user.id)
      .maybeSingle();

    const studentName =
      profile?.full_name ||
      user.user_metadata?.full_name ||
      "Student";

    const nameElement = document.getElementById("gusStudentName");
    if (nameElement) {
      nameElement.textContent = studentName;
    }

    const emailElement = document.getElementById("gusStudentEmail");
    if (emailElement) {
      emailElement.textContent = user.email || "";
    }
  }

  const logoutButton = document.getElementById("gusLogoutBtn");

  if (logoutButton) {
    logoutButton.addEventListener("click", async () => {
      logoutButton.disabled = true;
      logoutButton.textContent = "Logging out...";

      const { error } = await supabase.auth.signOut();

      if (error) {
        logoutButton.disabled = false;
        logoutButton.textContent = "Logout";
        alert("Logout नहीं हो सका: " + error.message);
        return;
      }

      window.location.replace("login.html");
    });
  }

  protectDashboard();
})();
