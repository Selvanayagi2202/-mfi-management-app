/*
  IMPORTANT:
  1) Replace only SUPABASE_URL and SUPABASE_ANON_KEY with your project's
     Project URL and publishable/anon key.
  2) NEVER put the service_role/secret key in this browser app.
  3) Do not use real customer data until all database policies are audited.
*/
const SUPABASE_URL = "https://hecniqbbpfwlqifgsmvc.supabase.co/rest/v1/";
const SUPABASE_ANON_KEY = "sb_publishable_6_i79iW5dregw_m6fompVw_3RkpfDM2";

const form = document.getElementById("login-form");
const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");
const message = document.getElementById("message");
const loginButton = document.getElementById("login-button");

document.getElementById("year").textContent = new Date().getFullYear();

document.getElementById("toggle-password").addEventListener("click", () => {
  const showing = passwordInput.type === "text";
  passwordInput.type = showing ? "password" : "text";
  document.getElementById("toggle-password").textContent = showing ? "Show" : "Hide";
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./service-worker.js").catch(() => {});
  });
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  message.textContent = "";
  if (!window.supabase) {
    message.textContent = "Unable to load the sign-in service. Check your internet connection.";
    return;
  }
  if (SUPABASE_URL.startsWith("PASTE_") || SUPABASE_ANON_KEY.startsWith("PASTE_")) {
    message.textContent = "App setup is not finished yet. Add your Supabase Project URL and publishable key first.";
    return;
  }

  loginButton.disabled = true;
  loginButton.textContent = "Signing in…";
  try {
    const client = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    const { data, error } = await client.auth.signInWithPassword({
      email: emailInput.value.trim(),
      password: passwordInput.value
    });
    if (error) throw error;

    const { data: profile, error: profileError } = await client
      .from("user_profiles")
      .select("full_name, role, is_active")
      .eq("id", data.user.id)
      .single();

    if (profileError) throw new Error("Login succeeded, but the staff profile could not be loaded. Contact Admin.");
    if (!profile || !profile.is_active) throw new Error("This account is inactive. Contact Admin.");

    // Temporary role-aware landing page. Full dashboards will be added next.
    document.querySelector(".login-card").innerHTML = `
      <div class="brand-mark">MFI</div>
      <p class="eyebrow">SIGNED IN SUCCESSFULLY</p>
      <h1>Welcome, ${escapeHtml(profile.full_name)}</h1>
      <p class="subtitle">Your role: <strong>${escapeHtml(profile.role.toUpperCase())}</strong></p>
      <p class="security-note">Your role-based dashboard will be connected in the next development step.</p>
      <button class="login-btn" id="sign-out-button" type="button">Sign Out</button>`;
    document.getElementById("sign-out-button").addEventListener("click", async () => {
      await client.auth.signOut();
      window.location.reload();
    });
  } catch (err) {
    message.textContent = err.message || "Sign-in failed. Please try again.";
  } finally {
    if (document.getElementById("login-button")) {
      loginButton.disabled = false;
      loginButton.textContent = "Sign In";
    }
  }
});

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[ch]);
}
