/*
  IMPORTANT:
  1) Replace only SUPABASE_URL and SUPABASE_ANON_KEY with your project's
     Project URL and publishable/anon key.
  2) NEVER put the service_role/secret key in this browser app.
  3) Do not use real customer data until all database policies are audited.
*/
const SUPABASE_URL = "https://hecniqbbpfwlqifgsmvc.supabase.co";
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
        const dashboardHTML = `
      <div class="brand-mark">MFI</div>
      <p class="eyebrow">ADMIN DASHBOARD</p>
      <h1>Welcome, ${escapeHtml(profile.full_name)}</h1>
      <p class="subtitle">Management Overview</p>

      <div class="dashboard-grid">
        <div class="dashboard-card">
          <span>Total Groups</span>
          <strong id="total-groups">Loading...</strong>
        </div>
        <div class="dashboard-card">
          <span>Total Members</span>
          <strong id="total-members">Loading...</strong>
        </div>
        <div class="dashboard-card">
          <span>Total Loan Disbursed</span>
          <strong id="total-disbursed">Loading...</strong>
        </div>
        <div class="dashboard-card">
          <span>Loan Outstanding</span>
          <strong id="loan-outstanding">Loading...</strong>
        </div>
        <div class="dashboard-card">
          <span>Today's Collection</span>
          <strong id="today-collection">Loading...</strong>
        </div>
        <div class="dashboard-card">
          <span>Pending Collection</span>
          <strong id="pending-collection">Loading...</strong>
        </div>
      </div>

      <button class="login-btn" id="sign-out-button" type="button">Sign Out</button>
    `;

    document.querySelector(".login-card").innerHTML = dashboardHTML;

    document.getElementById("sign-out-button").addEventListener("click", async () => {
      await client.auth.signOut();
      window.location.reload();
    });

    await loadAdminDashboard(client);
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
async function loadAdminDashboard(client) {
  const money = (amount) =>
    "₹" + Number(amount || 0).toLocaleString("en-IN", {
      maximumFractionDigits: 2
    });

  try {
    const [
      groupsResult,
      membersResult,
      loansResult,
      scheduleResult,
      allocationsResult,
      collectionsResult
    ] = await Promise.all([
      client.from("groups").select("id", { count: "exact", head: true }),
      client.from("members").select("id", { count: "exact", head: true }),
      client.from("loan_accounts").select("principal_amount, loan_status"),
      client.from("emi_schedule").select("id, due_date, total_due"),
      client.from("collection_allocations").select("emi_schedule_id, total_allocated"),
      client.from("collections").select("paid_amount, collection_date")
    ]);

    const results = [
      groupsResult, membersResult, loansResult,
      scheduleResult, allocationsResult, collectionsResult
    ];

    const failed = results.find(result => result.error);
    if (failed) throw failed.error;

    const loans = loansResult.data || [];
    const schedule = scheduleResult.data || [];
    const allocations = allocationsResult.data || [];
    const collections = collectionsResult.data || [];

    const totalDisbursed = loans
      .filter(loan => loan.loan_status === "disbursed")
      .reduce((sum, loan) => sum + Number(loan.principal_amount || 0), 0);

    const paidBySchedule = {};
    allocations.forEach(item => {
      const id = item.emi_schedule_id;
      paidBySchedule[id] = (paidBySchedule[id] || 0) +
        Number(item.total_allocated || 0);
    });

    const today = new Date().toLocaleDateString("en-CA");

    const outstanding = schedule.reduce((sum, item) => {
      return sum + Math.max(
        0,
        Number(item.total_due || 0) -
        Number(paidBySchedule[item.id] || 0)
      );
    }, 0);

    const pending = schedule.reduce((sum, item) => {
      if (item.due_date > today) return sum;
      return sum + Math.max(
        0,
        Number(item.total_due || 0) -
        Number(paidBySchedule[item.id] || 0)
      );
    }, 0);

    const todayCollection = collections.reduce((sum, item) => {
      const collectionDay = new Date(item.collection_date)
        .toLocaleDateString("en-CA");
      return collectionDay === today
        ? sum + Number(item.paid_amount || 0)
        : sum;
    }, 0);

    document.getElementById("total-groups").textContent =
      groupsResult.count ?? 0;

    document.getElementById("total-members").textContent =
      membersResult.count ?? 0;

    document.getElementById("total-disbursed").textContent =
      money(totalDisbursed);

    document.getElementById("loan-outstanding").textContent =
      money(outstanding);

    document.getElementById("today-collection").textContent =
      money(todayCollection);

    document.getElementById("pending-collection").textContent =
      money(pending);

  } catch (error) {
    console.error("Dashboard error:", error);
    document.querySelectorAll(".dashboard-card strong").forEach(item => {
      item.textContent = "Error";
    });
  }
}
