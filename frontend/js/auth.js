/* =============================================
   auth.js — Login, Register, Logout Logic
   Shared between index.html and dashboard.html
   ============================================= */

// ---- CONFIG ----
// Apna deployed backend URL yahan daalo jab deploy karo
// Abhi placeholder hai — deploy karne ke baad replace karna
const API_BASE = "http://localhost:5000";

// ---- HELPERS ----
function getToken() {
  return localStorage.getItem("sd_token");
}

function getUser() {
  try {
    return JSON.parse(localStorage.getItem("sd_user")) || null;
  } catch {
    return null;
  }
}

function saveAuth(token, user) {
  localStorage.setItem("sd_token", token);
  localStorage.setItem("sd_user", JSON.stringify(user));
}

function clearAuth() {
  localStorage.removeItem("sd_token");
  localStorage.removeItem("sd_user");
}

function authHeaders() {
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${getToken()}`,
  };
}

// ---- REDIRECT GUARDS ----
// If on index.html and already logged in → go to dashboard
if (
  window.location.pathname.includes("index.html") ||
  window.location.pathname === "/" ||
  window.location.pathname.endsWith("/frontend/")
) {
  if (getToken() && getUser()) {
    window.location.href = "dashboard.html";
  }
}

// If on dashboard.html and NOT logged in → go to login
if (window.location.pathname.includes("dashboard.html")) {
  if (!getToken() || !getUser()) {
    window.location.href = "index.html";
  }
}

// ---- TAB SWITCHING (Login Page) ----
function switchTab(tab) {
  const loginForm = document.getElementById("form-login");
  const registerForm = document.getElementById("form-register");
  const loginTab = document.getElementById("tab-login");
  const registerTab = document.getElementById("tab-register");

  if (!loginForm) return;

  if (tab === "login") {
    loginForm.classList.add("active");
    registerForm.classList.remove("active");
    loginTab.classList.add("active");
    registerTab.classList.remove("active");
  } else {
    registerForm.classList.add("active");
    loginForm.classList.remove("active");
    registerTab.classList.add("active");
    loginTab.classList.remove("active");
  }

  // Clear error messages
  const errors = document.querySelectorAll(".form-error, .form-success");
  errors.forEach((el) => {
    el.textContent = "";
    el.classList.add("hidden");
  });
}

// ---- PASSWORD TOGGLE ----
function togglePassword(inputId, btn) {
  const input = document.getElementById(inputId);
  if (!input) return;
  if (input.type === "password") {
    input.type = "text";
    btn.textContent = "🙈";
  } else {
    input.type = "password";
    btn.textContent = "👁";
  }
}

// ---- SET LOADING STATE ----
function setLoading(btnId, loading) {
  const btn = document.getElementById(btnId);
  if (!btn) return;
  const text = btn.querySelector(".btn-text");
  const loader = btn.querySelector(".btn-loader");
  if (loading) {
    btn.disabled = true;
    if (text) text.classList.add("hidden");
    if (loader) loader.classList.remove("hidden");
  } else {
    btn.disabled = false;
    if (text) text.classList.remove("hidden");
    if (loader) loader.classList.add("hidden");
  }
}

function showError(elementId, message) {
  const el = document.getElementById(elementId);
  if (!el) return;
  el.textContent = message;
  el.classList.remove("hidden");
}

function hideError(elementId) {
  const el = document.getElementById(elementId);
  if (!el) return;
  el.textContent = "";
  el.classList.add("hidden");
}

function showSuccess(elementId, message) {
  const el = document.getElementById(elementId);
  if (!el) return;
  el.textContent = message;
  el.classList.remove("hidden");
}

// ---- LOGIN ----
async function handleLogin(e) {
  e.preventDefault();
  hideError("login-error");
  setLoading("login-btn", true);

  const email = document.getElementById("login-email")?.value?.trim();
  const password = document.getElementById("login-password")?.value;

  if (!email || !password) {
    showError("login-error", "Please fill in all fields.");
    setLoading("login-btn", false);
    return;
  }

  try {
    const res = await fetch(`${API_BASE}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });

    const data = await res.json();

    if (res.ok && data.success) {
      saveAuth(data.token, data.user);
      window.location.href = "dashboard.html";
    } else {
      showError("login-error", data.message || "Login failed. Please try again.");
    }
  } catch (err) {
    showError(
      "login-error",
      "Cannot connect to server. Make sure backend is running."
    );
    console.error("Login error:", err);
  } finally {
    setLoading("login-btn", false);
  }
}

// ---- REGISTER ----
async function handleRegister(e) {
  e.preventDefault();
  hideError("reg-error");
  const successEl = document.getElementById("reg-success");
  if (successEl) successEl.classList.add("hidden");
  setLoading("reg-btn", true);

  const name = document.getElementById("reg-name")?.value?.trim();
  const email = document.getElementById("reg-email")?.value?.trim();
  const password = document.getElementById("reg-password")?.value;

  if (!name || !email || !password) {
    showError("reg-error", "Please fill in all fields.");
    setLoading("reg-btn", false);
    return;
  }

  if (password.length < 6) {
    showError("reg-error", "Password must be at least 6 characters.");
    setLoading("reg-btn", false);
    return;
  }

  try {
    const res = await fetch(`${API_BASE}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, email, password }),
    });

    const data = await res.json();

    if (res.ok && data.success) {
      showSuccess("reg-success", "✅ Account created! Please login.");
      document.getElementById("form-register").reset();
      setTimeout(() => switchTab("login"), 1500);
    } else {
      showError("reg-error", data.message || "Registration failed.");
    }
  } catch (err) {
    showError(
      "reg-error",
      "Cannot connect to server. Make sure backend is running."
    );
    console.error("Register error:", err);
  } finally {
    setLoading("reg-btn", false);
  }
}

// ---- LOGOUT ----
function handleLogout() {
  clearAuth();
  window.location.href = "index.html";
}

// ---- GOOGLE SIGN-IN ----
// GOOGLE_CLIENT_ID yahan daalo — apna actual Client ID paste karo
const GOOGLE_CLIENT_ID = "YOUR_GOOGLE_CLIENT_ID.apps.googleusercontent.com";

// Google GSI initialize karo jab page load ho
window.addEventListener("load", () => {
  if (typeof google === "undefined" || !GOOGLE_CLIENT_ID.includes(".apps.googleusercontent.com")) return;

  // Initialize Google Identity Services
  google.accounts.id.initialize({
    client_id: GOOGLE_CLIENT_ID,
    callback: handleGoogleCredential,
    auto_select: false,
  });

  // Login form pe button render karo
  const loginWrapper = document.getElementById("google-signin-login");
  if (loginWrapper) {
    google.accounts.id.renderButton(loginWrapper, {
      theme: "filled_black",   // dark theme
      size: "large",
      width: 340,
      text: "signin_with",
      shape: "rectangular",
      logo_alignment: "left",
    });
  }

  // Register form pe button render karo
  const registerWrapper = document.getElementById("google-signin-register");
  if (registerWrapper) {
    google.accounts.id.renderButton(registerWrapper, {
      theme: "filled_black",
      size: "large",
      width: 340,
      text: "signup_with",
      shape: "rectangular",
      logo_alignment: "left",
    });
  }
});

// Google se credential aane par call hoga
async function handleGoogleCredential(response) {
  const credential = response.credential; // Google JWT ID Token

  if (!credential) {
    alert("Google sign-in failed. Please try again.");
    return;
  }

  try {
    // Backend ko bhejo verify karne ke liye
    const res = await fetch(`${API_BASE}/api/auth/google`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ credential }),
    });

    const data = await res.json();

    if (res.ok && data.success) {
      saveAuth(data.token, data.user);
      window.location.href = "dashboard.html";
    } else {
      alert(data.message || "Google sign-in failed. Please try again.");
    }
  } catch (err) {
    console.error("Google auth error:", err);
    alert("Cannot connect to server. Make sure backend is deployed.");
  }
}

