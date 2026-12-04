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
<button class="login-btn" id="groups-button" type="button">
  Groups Management
</button>
      <button class="login-btn" id="sign-out-button" type="button">Sign Out</button>
    `;

    document.querySelector(".login-card").innerHTML = dashboardHTML;
document.getElementById("groups-button").addEventListener("click", () => {
  showGroupsPage(client);
});
    document.getElementById("sign-out-button").addEventListener("click", async () => {
      await client.auth.signOut();
      window.location.reload();
    });

    await loadAdminDashboard(client);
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
// GROUP MANAGEMENT

async function showGroupsPage(client) {
  const { data: groups, error } = await client
    .from("groups")
    .select(`
  *,
  assigned_so:user_profiles!groups_assigned_so_id_fkey (
  full_name
)
  )
`)
    .order("created_at", { ascending: false });

  if (error) {
    alert("Unable to load groups: " + error.message);
    return;
  }

async function showGroupsPage(client) {
  // Logged-in user role
  const { data: authData, error: authError } = await client.auth.getUser();

  if (authError || !authData.user) {
    alert("Unable to verify user.");
    return;
  }

  const { data: profile, error: profileError } = await client
    .from("user_profiles")
    .select("role")
    .eq("id", authData.user.id)
    .single();

  if (profileError) {
    alert("Unable to verify user role: " + profileError.message);
    return;
  }

  const isSO = String(profile.role || "").toUpperCase().startsWith("SO");

  // Load groups
  const { data: groups, error } = await client
    .from("groups")
    .select(`
      *,
      assigned_so:user_profiles!groups_assigned_so_id_fkey (
        full_name
      )
    `)
    .order("created_at", { ascending: false });

  if (error) {
    alert("Unable to load groups: " + error.message);
    return;
  }

  // Convert collection day into a common format
  function normalizeDay(day) {
    const value = String(day || "").trim().toLowerCase();

    const dayMap = {
      "monday": "monday",
      "mon": "monday",
      "திங்கள்": "monday",
      "செவ்வாய்": "tuesday",
      "tuesday": "tuesday",
      "tue": "tuesday",
      "wednesday": "wednesday",
      "wed": "wednesday",
      "புதன்": "wednesday",
      "thursday": "thursday",
      "thu": "thursday",
      "வியாழன்": "thursday",
      "friday": "friday",
      "fri": "friday",
      "வெள்ளி": "friday"
    };

    return dayMap[value] || value;
  }

  const days = [
    { key: "monday", label: "திங்கள்" },
    { key: "tuesday", label: "செவ்வாய்" },
    { key: "wednesday", label: "புதன்" },
    { key: "thursday", label: "வியாழன்" },
    { key: "friday", label: "வெள்ளி" }
  ];

  const content = `
    <div class="groups-page">

      <div class="groups-top">
        <p class="eyebrow">GROUP MANAGEMENT</p>
        <h1>Groups</h1>
        <p class="subtitle">Manage your groups</p>

        ${isSO ? `
          <button class="login-btn" id="new-group-button" type="button">
            + Create New Group
          </button>
        ` : ""}
      </div>

      <div id="group-list">
        ${
          groups.length === 0
            ? "<p class='groups-empty'>No groups created yet.</p>"
            : groups.map(group => `
                <div class="group-item"
                     data-day="${escapeHtml(normalizeDay(group.collection_day))}">

                  <div class="group-name">
                    <a href="#"
                       class="group-detail-link"
                       data-group-id="${group.id}">
                      ${escapeHtml(group.group_name)}
                    </a>
                  </div>

                  <div class="group-info-grid">
                    <div class="group-info">
                      <span>GROUP ID</span>
                      <strong>${escapeHtml(group.group_code || "-")}</strong>
                    </div>

                    <div class="group-info">
                      <span>VILLAGE</span>
                      <strong>${escapeHtml(group.village || "-")}</strong>
                    </div>

                    <div class="group-info">
                      <span>ASSIGNED SO</span>
                      <strong>${escapeHtml(group.assigned_so?.full_name || "-")}</strong>
                    </div>

                    <div class="group-info">
                      <span>COLLECTION DAY</span>
                      <strong>${escapeHtml(group.collection_day || "-")}</strong>
                    </div>
                  </div>

                </div>
              `).join("")
        }
      </div>

      <div class="groups-bottom">
        <div class="day-filter">
          ${days.map(day => `
            <button type="button"
                    class="day-filter-btn"
                    data-filter-day="${day.key}">
              ${day.label}
            </button>
          `).join("")}
        </div>
      </div>

    </div>
  `;

  document.querySelector(".login-card").innerHTML = content;

  // Group details click
  document.querySelectorAll(".group-detail-link").forEach(link => {
    link.addEventListener("click", event => {
      event.preventDefault();
      showGroupDetails(client, link.dataset.groupId);
    });
  });

  // Create group: SO only
  const newGroupButton = document.getElementById("new-group-button");

  if (newGroupButton && isSO) {
    newGroupButton.addEventListener("click", () => {
      showNewGroupForm(client);
    });
  }

  // Weekday filters
  document.querySelectorAll(".day-filter-btn").forEach(button => {
    button.addEventListener("click", () => {
      const selectedDay = button.dataset.filterDay;
      const wasActive = button.classList.contains("active");

      document.querySelectorAll(".day-filter-btn").forEach(btn => {
        btn.classList.remove("active");
      });

      document.querySelectorAll(".group-item").forEach(item => {
        const showAll = wasActive;
        item.style.display =
          showAll || item.dataset.day === selectedDay ? "block" : "none";
      });

      if (!wasActive) {
        button.classList.add("active");
      }
    });
  });
}

async function showNewGroupForm(client) {
    const { data: soUsers, error: soError } = await client
    .from("user_profiles")
    .select("id, full_name")
    .eq("role", "so")
    .eq("is_active", true)
    .order("full_name");

  if (soError) {
    alert("Unable to load SO list: " + soError.message);
    return;
  }
  document.querySelector(".login-card").innerHTML = `
    <div class="brand-mark">MFI</div>
    <p class="eyebrow">GROUP MANAGEMENT</p>
    <h1>Create New Group</h1>

    <form id="new-group-form">
      <label>Group ID</label>
<input
  id="group-code"
  type="text"
  placeholder="Automatically generated when saved"
  readonly
>

      <label>Group Name</label>
      <input id="group-name" required placeholder="Enter group name">

      <label>Village</label>
      <input id="group-village" placeholder="Enter village">
      <label>Group Leader Name</label>
<input
  id="group-leader-name"
  type="text"
  placeholder="Enter group leader name"
>

<label>Group Leader Mobile Number</label>
<input
  id="group-leader-mobile"
  type="tel"
  maxlength="10"
  placeholder="Enter 10 digit mobile number"
>
<label>Assigned Sales Officer</label>
<select id="assigned-so" required>
  <option value="">Select Sales Officer</option>
  ${soUsers.map(so => `
    <option value="${so.id}">
      ${escapeHtml(so.full_name)}
    </option>
  `).join("")}
</select>
      <label>Full Address</label>
      <textarea id="group-address" placeholder="Enter full address"></textarea>

      <label>Collection Day</label>
      <select id="collection-day" required>
        <option value="">Select Day</option>
        <option>Monday</option>
        <option>Tuesday</option>
        <option>Wednesday</option>
        <option>Thursday</option>
        <option>Friday</option>
      </select>

      <button class="login-btn" type="submit">Save Group</button>
    </form>

    <button class="login-btn" id="back-groups-button" type="button">
      Back to Groups
    </button>
  `;
  document.getElementById("back-groups-button").addEventListener("click", () => {
    showGroupsPage(client);
  });

  document.getElementById("new-group-form").addEventListener("submit", async (event) => {
    event.preventDefault();

    const group = {
  group_name: document.getElementById("group-name").value.trim(),
  village: document.getElementById("group-village").value.trim(),
  assigned_so_id: document.getElementById("assigned-so").value,
  group_leader_name: document.getElementById("group-leader-name").value.trim(),
  group_leader_mobile: document.getElementById("group-leader-mobile").value.trim(),
  full_address: document.getElementById("group-address").value.trim(),
  collection_day: document.getElementById("collection-day").value
};

const { data, error } = await client
  .from("groups")
  .insert(group)
  .select("group_code")
  .single();

if (error) {
  alert("Unable to save group: " + error.message);
  return;
}

alert("Group created successfully!\nGroup ID: " + data.group_code);
showGroupsPage(client);
  });
}
async function showGroupDetails(client, groupId) {
  const { data: group, error } = await client
    .from("groups")
    .select(`
      *,
      assigned_so:user_profiles!groups_assigned_so_id_fkey (
        full_name
      )
    `)
    .eq("id", groupId)
    .single();

  if (error) {
    alert("Unable to load group details: " + error.message);
    return;
  }

  const { count, error: memberError } = await client
    .from("members")
    .select("*", { count: "exact", head: true })
    .eq("group_id", groupId);

  if (memberError) {
    alert("Unable to load member count: " + memberError.message);
    return;
  }

  const { data: members, error: membersListError } = await client
    .from("members")
    .select("*")
    .eq("group_id", groupId)
    .order("created_at", { ascending: true });

  if (membersListError) {
    alert("Unable to load members: " + membersListError.message);
    return;
}
  
  document.querySelector(".login-card").innerHTML = `
    <div class="brand-mark">MFI</div>
    <p class="eyebrow">GROUP DETAILS</p>
    <h1>${escapeHtml(group.group_name)}</h1>

    <div class="dashboard-card">
      <p><strong>Group ID:</strong> ${escapeHtml(group.group_code)}</p>
      <p><strong>Village:</strong> ${escapeHtml(group.village || "-")}</p>
      <p><strong>Address:</strong> ${escapeHtml(group.full_address || "-")}</p>
      <p><strong>Group Leader:</strong> ${escapeHtml(group.group_leader_name || "-")}</p>
      <p><strong>Leader Mobile:</strong> ${escapeHtml(group.group_leader_mobile || "-")}</p>
      <p><strong>Assigned SO:</strong> ${escapeHtml(group.assigned_so?.full_name || "-")}</p>
      <p><strong>Collection Day:</strong> ${escapeHtml(group.collection_day || "-")}</p>
      <p><strong>Total Members:</strong> ${count ?? 0}</p>
    </div>
<h2>Group Members</h2>

<div id="member-list">
  ${
    members.length === 0
      ? "<p>No members added yet.</p>"
      : members.map(member => `
        <div class="dashboard-card">
          <strong>
  <a href="#" class="member-detail-link" data-member-id="${member.id}">
    ${escapeHtml(member.member_name)}
  </a>
</strong>
          <p>Member ID: ${escapeHtml(member.member_code)}</p>
          <p>Mobile: ${escapeHtml(member.mobile_number || "-")}</p>
          <p>Joining Date: ${escapeHtml(member.joining_date || "-")}</p>
          <p>Status: ${escapeHtml(member.member_status || "-")}</p>
        </div>
      `).join("")
  }
</div>
    <button class="login-btn" id="add-member-button" type="button">
      + Add New Member
    </button>

    <button class="login-btn" id="back-groups-button" type="button">
      Back to Groups
    </button>
  `;
document.getElementById("add-member-button")
  .addEventListener("click", () => {
    showAddMemberForm(client, groupId);
  });
  document.getElementById("back-groups-button")
    .addEventListener("click", () => showGroupsPage(client));
}

async function showAddMemberForm(client, groupId) {
  const { data: group, error } = await client
    .from("groups")
    .select("group_name, group_code")
    .eq("id", groupId)
    .single();

  if (error) {
    alert("Unable to load group: " + error.message);
    return;
  }

  document.querySelector(".login-card").innerHTML = `
    <div class="brand-mark">MFI</div>
    <p class="eyebrow">MEMBER MANAGEMENT</p>
    <h1>Add New Member</h1>
    <p class="subtitle">
      ${escapeHtml(group.group_name)} - ${escapeHtml(group.group_code)}
    </p>

    <form id="new-member-form">
      <label>Member Name</label>
      <input id="member-name" type="text" required>

      <label>Date of Birth</label>
      <input id="member-dob" type="date">

      <label>Mobile Number</label>
      <input id="member-mobile" type="tel" required>

      <label>Full Address</label>
      <textarea id="member-address" required></textarea>

      <label>Aadhaar Last 4 Digits</label>
      <input id="member-aadhaar" type="text"
        inputmode="numeric" maxlength="4" pattern="[0-9]{4}">

      <label>Joining Date</label>
      <input id="member-joining-date" type="date" required>

      <button class="login-btn" type="submit">
        Save Member
      </button>
    </form>

    <button class="login-btn" id="cancel-member-button" type="button">
      Back to Group
    </button>
  `;
  generateMemberSubmitCode(client, groupId);
  document.getElementById("cancel-member-button")
    .addEventListener("click", () => showGroupDetails(client, groupId));
}

function generateMemberCode() {
  return "MEM" + Date.now();
}

function generateMemberSubmitCode(client, groupId) {
  document.getElementById("new-member-form")
    .addEventListener("submit", async (event) => {
      event.preventDefault();
alert("Member form submitted!");
      const member = {
        member_code: generateMemberCode(),
        group_id: groupId,
        member_name: document.getElementById("member-name").value.trim(),
        date_of_birth: document.getElementById("member-dob").value || null,
        mobile_number: document.getElementById("member-mobile").value.trim(),
        full_address: document.getElementById("member-address").value.trim(),
        aadhaar_last4: document.getElementById("member-aadhaar").value.trim() || null,
        joining_date: document.getElementById("member-joining-date").value,
        member_status: "active"
      };

      const { error } = await client
        .from("members")
        .insert(member);

      if (error) {
        alert("Unable to save member: " + error.message);
        return;
      }

      alert("Member added successfully!");
      showGroupDetails(client, groupId);
    });
}
