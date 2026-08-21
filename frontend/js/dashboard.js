/* =============================================
   dashboard.js — Main Dashboard Logic
   Todos, Timer, Profile, Overview
   ============================================= */

let allTodos = [];
let currentFilter = "all";
let timerInterval = null;
let timerStartTime = null;
let timerRunning = false;

// ---- INIT ----
document.addEventListener("DOMContentLoaded", () => {
  initDashboard();
});

async function initDashboard() {
  const user = getUser();
  if (!user) return;

  // Set user info in topbar
  const greeting = document.getElementById("user-greeting");
  const avatar = document.getElementById("user-avatar");
  if (greeting) greeting.textContent = `Hi, ${user.name?.split(" ")[0]} 👋`;
  if (avatar) avatar.textContent = user.name?.[0]?.toUpperCase() || "U";

  // Load initial data
  await Promise.all([loadTodos(), loadTodayStats()]);
  renderOverview();

  // Check if timer was running (persisted in localStorage)
  const savedStart = localStorage.getItem("sd_timer_start");
  if (savedStart) {
    const parsed = parseInt(savedStart);
    if (!isNaN(parsed)) {
      timerStartTime = parsed;
      timerRunning = true;
      startTimerUI();
    }
  }
}

// ---- SECTION NAVIGATION ----
function showSection(name, navEl) {
  // Hide all sections
  document.querySelectorAll(".section").forEach((s) => s.classList.remove("active"));
  document.querySelectorAll(".nav-item").forEach((n) => n.classList.remove("active"));

  const section = document.getElementById(`section-${name}`);
  if (section) section.classList.add("active");
  if (navEl) navEl.classList.add("active");

  // Update topbar title
  const titles = {
    overview: "Overview",
    todos: "Task Manager",
    timer: "Time Tracker",
    ai: "AI Assistant",
    profile: "My Profile",
  };
  const titleEl = document.getElementById("topbar-title");
  if (titleEl) titleEl.textContent = titles[name] || name;

  // Load section-specific data
  if (name === "profile") loadProfile();
  if (name === "timer") loadTodayStats();
  if (name === "overview") renderOverview();

  // Close sidebar on mobile
  const sidebar = document.getElementById("sidebar");
  if (sidebar && window.innerWidth < 768) {
    sidebar.classList.remove("open");
  }
}

// ---- SIDEBAR TOGGLE (mobile) ----
function toggleSidebar() {
  const sidebar = document.getElementById("sidebar");
  if (sidebar) sidebar.classList.toggle("open");
}

// ==========================
//   TODOS
// ==========================

async function loadTodos() {
  try {
    const res = await fetch(`${API_BASE}/api/todos`, {
      headers: authHeaders(),
    });
    if (!res.ok) throw new Error("Failed to load todos");
    allTodos = await res.json();
    renderTodos();
  } catch (err) {
    console.error("Load todos error:", err);
    document.getElementById("todos-list").innerHTML =
      '<p class="empty-state">Failed to load tasks. Please refresh.</p>';
  }
}

function renderTodos() {
  const container = document.getElementById("todos-list");
  if (!container) return;

  let filtered = allTodos;
  if (currentFilter === "pending") filtered = allTodos.filter((t) => !t.completed);
  if (currentFilter === "done") filtered = allTodos.filter((t) => t.completed);

  if (filtered.length === 0) {
    container.innerHTML = `<p class="empty-state">
      ${currentFilter === "done" ? "No completed tasks yet 🏅" : "No tasks yet! Add one above ✨"}
    </p>`;
    return;
  }

  container.innerHTML = filtered
    .map(
      (todo) => `
    <div class="todo-item ${todo.completed ? "completed" : ""}" id="todo-${todo._id}">
      <input
        type="checkbox"
        class="todo-checkbox"
        ${todo.completed ? "checked" : ""}
        onchange="toggleTodo('${todo._id}', this.checked)"
        aria-label="Toggle task completion"
      />
      <div class="todo-info">
        <div class="todo-title">${escapeHtml(todo.title)}</div>
        <div class="todo-meta">
          <span class="priority-badge priority-${todo.priority}">${todo.priority}</span>
          ${todo.dueDate ? `<span class="todo-due">📅 ${formatDate(todo.dueDate)}</span>` : ""}
        </div>
      </div>
      <div class="todo-actions">
        <button class="btn-icon delete" onclick="deleteTodo('${todo._id}')" title="Delete task">🗑</button>
      </div>
    </div>
  `
    )
    .join("");
}

function filterTodos(filter, btn) {
  currentFilter = filter;
  document.querySelectorAll(".filter-btn").forEach((b) => b.classList.remove("active"));
  if (btn) btn.classList.add("active");
  renderTodos();
}

async function createTodo() {
  const titleInput = document.getElementById("todo-title");
  const priorityInput = document.getElementById("todo-priority");
  const dueInput = document.getElementById("todo-due");
  const btn = document.getElementById("add-todo-btn");

  const title = titleInput?.value?.trim();
  if (!title) {
    titleInput?.focus();
    return;
  }

  btn.disabled = true;
  btn.textContent = "Adding...";

  try {
    const res = await fetch(`${API_BASE}/api/todos`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({
        title,
        priority: priorityInput?.value || "medium",
        dueDate: dueInput?.value || null,
      }),
    });

    const data = await res.json();

    if (res.ok) {
      allTodos.unshift(data.todo);
      renderTodos();
      renderOverview();
      titleInput.value = "";
      if (dueInput) dueInput.value = "";
    } else {
      alert(data.message || "Failed to create task.");
    }
  } catch (err) {
    console.error("Create todo error:", err);
    alert("Server error. Please try again.");
  } finally {
    btn.disabled = false;
    btn.textContent = "+ Add";
  }
}

async function toggleTodo(id, completed) {
  try {
    const res = await fetch(`${API_BASE}/api/todos/${id}`, {
      method: "PUT",
      headers: authHeaders(),
      body: JSON.stringify({ completed }),
    });

    if (res.ok) {
      const idx = allTodos.findIndex((t) => t._id === id);
      if (idx !== -1) allTodos[idx].completed = completed;
      renderTodos();
      renderOverview();
    }
  } catch (err) {
    console.error("Toggle todo error:", err);
  }
}

async function deleteTodo(id) {
  if (!confirm("Delete this task?")) return;

  try {
    const res = await fetch(`${API_BASE}/api/todos/${id}`, {
      method: "DELETE",
      headers: authHeaders(),
    });

    if (res.ok) {
      allTodos = allTodos.filter((t) => t._id !== id);
      renderTodos();
      renderOverview();
    }
  } catch (err) {
    console.error("Delete todo error:", err);
  }
}

// ==========================
//   OVERVIEW
// ==========================

function renderOverview() {
  // Update stat cards
  const total = allTodos.length;
  const completed = allTodos.filter((t) => t.completed).length;

  const elTotal = document.getElementById("stat-total-tasks");
  const elCompleted = document.getElementById("stat-completed-tasks");
  if (elTotal) elTotal.textContent = total;
  if (elCompleted) elCompleted.textContent = completed;

  // Recent tasks list (last 5)
  const container = document.getElementById("overview-tasks-list");
  if (!container) return;

  const recent = allTodos.slice(0, 5);
  if (recent.length === 0) {
    container.innerHTML = '<p class="empty-state">No tasks yet. Go to Tasks to add one!</p>';
    return;
  }

  container.innerHTML = recent
    .map(
      (t) => `
    <div class="mini-task-item ${t.completed ? "done" : ""}">
      <span>${t.completed ? "✅" : "⬜"}</span>
      <span>${escapeHtml(t.title)}</span>
      <span class="priority-badge priority-${t.priority}" style="margin-left:auto">${t.priority}</span>
    </div>
  `
    )
    .join("");
}

// ==========================
//   TIMER
// ==========================

async function loadTodayStats() {
  try {
    const res = await fetch(`${API_BASE}/api/time/today`, {
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok || !data.success) return;

    const elSessions = document.getElementById("ts-sessions");
    const elMinutes = document.getElementById("ts-minutes");
    const elPoints = document.getElementById("ts-points");
    const elStatMinutes = document.getElementById("stat-today-minutes");
    const elStatPoints = document.getElementById("stat-today-points");

    if (elSessions) elSessions.textContent = data.totalSessions;
    if (elMinutes) elMinutes.textContent = `${data.totalMinutes} min`;
    if (elPoints) elPoints.textContent = data.totalPoints;
    if (elStatMinutes) elStatMinutes.textContent = data.totalMinutes;
    if (elStatPoints) elStatPoints.textContent = data.totalPoints;

    // Render sessions list
    const sessionsList = document.getElementById("today-sessions-list");
    if (sessionsList) {
      if (!data.sessions || data.sessions.length === 0) {
        sessionsList.innerHTML = '<p class="empty-state">No sessions yet today</p>';
      } else {
        sessionsList.innerHTML = data.sessions
          .map(
            (s) => `
          <div class="session-item">
            <span>${s.durationMinutes} min</span>
            <span class="session-pts">+${s.pointsEarned} pts</span>
          </div>
        `
          )
          .join("");
      }
    }
  } catch (err) {
    console.error("Load today stats error:", err);
  }
}

async function startTimer() {
  try {
    const res = await fetch(`${API_BASE}/api/time/start`, {
      method: "POST",
      headers: authHeaders(),
    });

    const data = await res.json();

    if (res.ok && data.success) {
      timerStartTime = Date.now();
      localStorage.setItem("sd_timer_start", timerStartTime.toString());
      timerRunning = true;
      startTimerUI();
    } else {
      alert(data.message || "Failed to start timer.");
    }
  } catch (err) {
    console.error("Start timer error:", err);
    alert("Server error. Please try again.");
  }
}

async function stopTimer() {
  try {
    const res = await fetch(`${API_BASE}/api/time/stop`, {
      method: "POST",
      headers: authHeaders(),
    });

    const data = await res.json();

    if (res.ok && data.success) {
      clearInterval(timerInterval);
      timerInterval = null;
      timerRunning = false;
      timerStartTime = null;
      localStorage.removeItem("sd_timer_start");
      stopTimerUI(data.session);
      await loadTodayStats();
    } else {
      alert(data.message || "Failed to stop timer.");
    }
  } catch (err) {
    console.error("Stop timer error:", err);
    alert("Server error. Please try again.");
  }
}

function startTimerUI() {
  const display = document.getElementById("timer-display");
  const status = document.getElementById("timer-status");
  const startBtn = document.getElementById("timer-start-btn");
  const stopBtn = document.getElementById("timer-stop-btn");

  if (startBtn) startBtn.classList.add("hidden");
  if (stopBtn) stopBtn.classList.remove("hidden");
  if (status) status.textContent = "🔴 Session in progress...";
  if (display) display.classList.add("running");

  timerInterval = setInterval(() => {
    const elapsed = Math.floor((Date.now() - timerStartTime) / 1000);
    const h = Math.floor(elapsed / 3600);
    const m = Math.floor((elapsed % 3600) / 60);
    const s = elapsed % 60;
    if (display) {
      display.textContent = `${pad(h)}:${pad(m)}:${pad(s)}`;
    }
  }, 1000);
}

function stopTimerUI(session) {
  const display = document.getElementById("timer-display");
  const status = document.getElementById("timer-status");
  const startBtn = document.getElementById("timer-start-btn");
  const stopBtn = document.getElementById("timer-stop-btn");

  if (display) {
    display.textContent = "00:00:00";
    display.classList.remove("running");
  }
  if (startBtn) startBtn.classList.remove("hidden");
  if (stopBtn) stopBtn.classList.add("hidden");
  if (status && session) {
    status.textContent = `✅ Session saved! ${session.durationMinutes} min — +${session.pointsEarned} points`;
  } else if (status) {
    status.textContent = "Ready to start";
  }
}

// ==========================
//   PROFILE
// ==========================

function loadProfile() {
  const user = getUser();
  if (!user) return;

  const nameInput = document.getElementById("profile-name");
  const emailInput = document.getElementById("profile-email");
  const mobileInput = document.getElementById("profile-mobile");
  const nameDisplay = document.getElementById("profile-name-display");
  const emailDisplay = document.getElementById("profile-email-display");
  const avatarBig = document.getElementById("profile-avatar-big");

  if (nameInput) nameInput.value = user.name || "";
  if (emailInput) emailInput.value = user.email || "";
  if (mobileInput) mobileInput.value = user.mobile || "";
  if (nameDisplay) nameDisplay.textContent = user.name || "User";
  if (emailDisplay) emailDisplay.textContent = user.email || "";
  if (avatarBig) avatarBig.textContent = user.name?.[0]?.toUpperCase() || "U";
}

async function updateProfile(e) {
  e.preventDefault();
  hideError("profile-error");
  const successEl = document.getElementById("profile-success");
  if (successEl) successEl.classList.add("hidden");
  setLoading("profile-save-btn", true);

  const name = document.getElementById("profile-name")?.value?.trim();
  const email = document.getElementById("profile-email")?.value?.trim();
  const mobile = document.getElementById("profile-mobile")?.value?.trim();

  if (!name || !email) {
    showError("profile-error", "Name and email are required.");
    setLoading("profile-save-btn", false);
    return;
  }

  try {
    const res = await fetch(`${API_BASE}/api/auth/update-profile`, {
      method: "PUT",
      headers: authHeaders(),
      body: JSON.stringify({ name, email, mobile }),
    });

    const data = await res.json();

    if (res.ok && data.success) {
      const current = getUser();
      const updated = { ...current, ...data.user };
      localStorage.setItem("sd_user", JSON.stringify(updated));

      showSuccess("profile-success", "✅ Profile updated successfully!");

      // Update UI
      const greeting = document.getElementById("user-greeting");
      const avatar = document.getElementById("user-avatar");
      const nameDisplay = document.getElementById("profile-name-display");
      const emailDisplay = document.getElementById("profile-email-display");
      const avatarBig = document.getElementById("profile-avatar-big");

      if (greeting) greeting.textContent = `Hi, ${name.split(" ")[0]} 👋`;
      if (avatar) avatar.textContent = name[0]?.toUpperCase() || "U";
      if (nameDisplay) nameDisplay.textContent = name;
      if (emailDisplay) emailDisplay.textContent = email;
      if (avatarBig) avatarBig.textContent = name[0]?.toUpperCase() || "U";
    } else {
      showError("profile-error", data.message || "Failed to update profile.");
    }
  } catch (err) {
    showError("profile-error", "Server error. Please try again.");
    console.error("Update profile error:", err);
  } finally {
    setLoading("profile-save-btn", false);
  }
}

// ==========================
//   UTILITIES
// ==========================

function pad(n) {
  return n.toString().padStart(2, "0");
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.appendChild(document.createTextNode(str));
  return div.innerHTML;
}

function formatDate(dateStr) {
  if (!dateStr) return "";
  const d = new Date(dateStr);
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}
