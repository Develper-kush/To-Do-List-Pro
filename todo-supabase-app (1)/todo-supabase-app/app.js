(() => {
  const cfg = window.APP_CONFIG || {};
  const clientLib = window.supabase;
  const $ = id => document.getElementById(id);
  const authView = $("authView"), appView = $("appView");
  let db = null, sessionUser = null, profile = null, tasks = [], filter = "all", mode = "login";

  function message(id, text, success=false) {
    const el = $(id); el.textContent = text; el.classList.toggle("success", success);
  }
  function escapeText(value) { return String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
  function showAuth() {
    authView.classList.remove("hidden"); appView.classList.add("hidden"); $("userBar").classList.add("hidden");
  }
  function showApp() {
    authView.classList.add("hidden"); appView.classList.remove("hidden"); $("userBar").classList.remove("hidden");
    $("userEmail").textContent = sessionUser.email || "";
    $("welcomeTitle").textContent = `Hello, ${profile?.full_name || sessionUser.email?.split("@")[0] || "there"}`;
    const admin = profile?.role === "admin";
    $("roleBadge").classList.toggle("hidden", !admin);
    $("adminPanel").classList.toggle("hidden", !admin);
  }
  function setMode(next) {
    mode = next;
    $("loginTab").classList.toggle("active", mode === "login");
    $("signupTab").classList.toggle("active", mode === "signup");
    $("nameWrap").classList.toggle("hidden", mode !== "signup");
    $("authTitle").textContent = mode === "login" ? "Welcome back" : "Create your account";
    $("authHint").textContent = mode === "login" ? "Log in to continue to your tasks." : "Sign up to save tasks to your account.";
    $("authSubmit").textContent = mode === "login" ? "Log in" : "Create account";
    $("passwordInput").autocomplete = mode === "login" ? "current-password" : "new-password";
    message("authMessage", "");
  }
  async function init() {
    if (!cfg.SUPABASE_URL || cfg.SUPABASE_URL.includes("YOUR-PROJECT") ||
        !cfg.SUPABASE_ANON_KEY || cfg.SUPABASE_ANON_KEY.includes("YOUR-SUPABASE")) {
      showAuth(); message("authMessage", "Setup required: add your Supabase URL and anon/publishable key in config.js."); return;
    }
    if (!clientLib?.createClient) { message("authMessage", "Could not load Supabase. Check your internet connection."); return; }
    db = clientLib.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
    const { data, error } = await db.auth.getSession();
    if (error) { message("authMessage", error.message); return; }
    if (data.session) await loadUser(data.session.user); else showAuth();
    db.auth.onAuthStateChange((_event, session) => {
      setTimeout(async () => {
        if (session?.user) await loadUser(session.user);
        else { sessionUser = null; profile = null; showAuth(); }
      }, 0);
    });
  }
  async function loadUser(user) {
    sessionUser = user;
    const { data, error } = await db.from("profiles").select("id, full_name, role, created_at").eq("id", user.id).single();
    if (error) { showAuth(); message("authMessage", "Could not load profile: " + error.message); return; }
    profile = data; showApp(); await loadTasks();
    if (profile.role === "admin") await loadAdmin();
  }
  $("loginTab").addEventListener("click", () => setMode("login"));
  $("signupTab").addEventListener("click", () => setMode("signup"));
  $("authForm").addEventListener("submit", async e => {
    e.preventDefault(); if (!db) return;
    const email = $("emailInput").value.trim(), password = $("passwordInput").value;
    $("authSubmit").disabled = true; message("authMessage", "Please wait…");
    try {
      if (mode === "signup") {
        const full_name = $("nameInput").value.trim();
        const { data, error } = await db.auth.signUp({ email, password, options: { data: { full_name } } });
        if (error) throw error;
        if (data.session) { message("authMessage", "Account created.", true); }
        else { message("authMessage", "Account created. Check your email to confirm, then log in.", true); }
      } else {
        const { error } = await db.auth.signInWithPassword({ email, password });
        if (error) throw error;
        message("authMessage", "Logged in.", true);
      }
    } catch (err) { message("authMessage", err.message || "Something went wrong."); }
    finally { $("authSubmit").disabled = false; }
  });
  $("logoutBtn").addEventListener("click", async () => {
    if (db) { const { error } = await db.auth.signOut(); if (error) message("appMessage", error.message); }
  });
  async function loadTasks() {
    const { data, error } = await db.from("tasks").select("id, title, completed, priority, due_date, created_at").order("created_at", { ascending: false });
    if (error) { message("appMessage", "Could not load tasks: " + error.message); return; }
    tasks = data || []; renderTasks();
  }
  function renderTasks() {
    const visible = tasks.filter(t => filter === "all" || (filter === "pending" ? !t.completed : t.completed));
    $("taskList").innerHTML = visible.map(t => `
      <article class="task-row ${t.completed ? "done" : ""}" data-id="${t.id}">
        <input class="task-check" type="checkbox" ${t.completed ? "checked" : ""} aria-label="Mark complete">
        <div class="task-main"><div class="task-title">${escapeText(t.title)}</div>
          <div class="task-meta">${t.due_date ? "Due " + escapeText(t.due_date) + " · " : ""}Added ${new Date(t.created_at).toLocaleDateString()}</div>
        </div>
        <span class="priority ${t.priority}">${t.priority}</span>
        <div class="task-actions"><button class="icon-btn edit-btn" type="button">Edit</button><button class="icon-btn delete-btn" type="button">Delete</button></div>
      </article>`).join("");
    $("emptyState").classList.toggle("hidden", visible.length !== 0);
    $("totalCount").textContent = tasks.length;
    $("doneCount").textContent = tasks.filter(t => t.completed).length;
    $("pendingCount").textContent = tasks.filter(t => !t.completed).length;
  }
  $("taskForm").addEventListener("submit", async e => {
    e.preventDefault(); const title = $("taskInput").value.trim(); if (!title) return;
    const { error } = await db.from("tasks").insert({ user_id: sessionUser.id, title, priority: $("priorityInput").value, due_date: $("dueInput").value || null });
    if (error) message("appMessage", error.message);
    else { $("taskInput").value = ""; $("dueInput").value = ""; message("appMessage", "Task added.", true); await loadTasks(); }
  });
  $("taskList").addEventListener("click", async e => {
    const row = e.target.closest(".task-row"); if (!row) return;
    const task = tasks.find(t => t.id === row.dataset.id); if (!task) return;
    let error = null;
    if (e.target.classList.contains("delete-btn")) {
      if (!confirm("Delete this task?")) return;
      ({ error } = await db.from("tasks").delete().eq("id", task.id));
    } else if (e.target.classList.contains("edit-btn")) {
      const title = prompt("Edit task:", task.title); if (title === null) return;
      if (!title.trim()) { message("appMessage", "Task title cannot be empty."); return; }
      ({ error } = await db.from("tasks").update({ title: title.trim() }).eq("id", task.id));
    }
    if (error) message("appMessage", error.message); else await loadTasks();
  });
  $("taskList").addEventListener("change", async e => {
    if (!e.target.classList.contains("task-check")) return;
    const row = e.target.closest(".task-row"), task = tasks.find(t => t.id === row?.dataset.id); if (!task) return;
    const { error } = await db.from("tasks").update({ completed: e.target.checked }).eq("id", task.id);
    if (error) message("appMessage", error.message); else await loadTasks();
  });
  document.querySelectorAll(".filter").forEach(btn => btn.addEventListener("click", () => {
    filter = btn.dataset.filter; document.querySelectorAll(".filter").forEach(b => b.classList.toggle("active", b === btn)); renderTasks();
  }));
  $("clearDoneBtn").addEventListener("click", async () => {
    if (!confirm("Delete all completed tasks?")) return;
    const { error } = await db.from("tasks").delete().eq("completed", true);
    if (error) message("appMessage", error.message); else await loadTasks();
  });
  async function loadAdmin() {
    message("adminMessage", "Loading admin data…");
    const [usersResult, tasksResult] = await Promise.all([
      db.from("profiles").select("id, full_name, role, created_at").order("created_at", { ascending: false }),
      db.from("tasks").select("id, user_id")
    ]);
    if (usersResult.error || tasksResult.error) {
      message("adminMessage", usersResult.error?.message || tasksResult.error?.message); return;
    }
    const users = usersResult.data || [], allTasks = tasksResult.data || [];
    $("userCount").textContent = users.length; $("adminTaskCount").textContent = allTasks.length;
    // Email addresses are intentionally not stored in profiles. Auth user emails are private
    // and are not exposed to the browser client. Use Supabase Auth admin tools for email lookup.
    const taskCounts = allTasks.reduce((counts, task) => {
      counts[task.user_id] = (counts[task.user_id] || 0) + 1;
      return counts;
    }, {});
    $("usersTable").innerHTML = users.map(u => `<tr><td>${escapeText(u.full_name || "—")}${u.role === "admin" ? " · Admin" : ""}</td><td>Private</td><td>${new Date(u.created_at).toLocaleDateString()}</td><td>${taskCounts[u.id] || 0}</td></tr>`).join("");
    message("adminMessage", "User profile list loaded. Emails are kept private; manage account emails in Supabase Auth.", true);
  }
  $("refreshAdminBtn").addEventListener("click", loadAdmin);
  init();
})();
