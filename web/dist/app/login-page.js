import { kodaAPI } from "/app/api.js";

const root = document.getElementById("koda-login-root");

const EYE_OPEN_SVG = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>`;
const EYE_CLOSED_SVG = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" x2="22" y1="2" y2="22"/></svg>`;
const GOOGLE_SVG = `<svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/></svg>`;

function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getSafeReturnTo() {
  const params = new URLSearchParams(window.location.search);
  const raw = (params.get("return_to") || "").trim();
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) {
    return "/app";
  }
  try {
    const parsed = new URL(raw, window.location.origin);
    if (parsed.origin !== window.location.origin) {
      return "/app";
    }
    const clean = parsed.pathname + parsed.search + parsed.hash;
    if (parsed.pathname === "/login" || parsed.pathname === "/login.html" || parsed.pathname === "/signup") {
      return "/app";
    }
    return clean || "/app";
  } catch (_) {
    return "/app";
  }
}

function getInitialMode() {
  const params = new URLSearchParams(window.location.search);
  const qMode = params.get("mode") || params.get("auth") || "";
  if (window.location.pathname === "/signup" || qMode === "signup") {
    return "signup";
  }
  if (qMode === "forgot") return "forgot";
  if (qMode === "reset") return "reset";
  return "login";
}

const state = {
  mode: getInitialMode(),
  loading: false,
  error: "",
  notice: "",
  email: "",
  name: "",
  googleConfigured: false,
  emailProviderConfigured: false,
  canonicalBackendRequired: false,
  authenticatedUser: null,
  returnTo: getSafeReturnTo(),
};

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

function renderGoogleBlock() {
  if (!state.googleConfigured) return "";
  return `
    <button type="button" class="auth-btn-secondary" data-action="google-login" ${state.loading ? "disabled" : ""}>
      ${GOOGLE_SVG}
      <span>Continue with Google</span>
    </button>
    <div class="auth-divider" aria-hidden="true">
      <span class="auth-divider-line"></span>
      <span class="auth-divider-text">OR</span>
      <span class="auth-divider-line"></span>
    </div>
  `;
}

function renderAlerts() {
  const backendWarn = state.canonicalBackendRequired
    ? `<div class="auth-alert auth-alert--warn" role="status">Canonical Koda Go backend is not connected. <a href="/settings/developer">Configure backend URL</a> to sign in or register.</div>`
    : "";
  const errHtml = state.error
    ? `<div class="auth-alert auth-alert--error" role="alert">${esc(state.error)}</div>`
    : "";
  const noticeHtml = state.notice
    ? `<div class="auth-alert auth-alert--notice" role="status">${esc(state.notice)}</div>`
    : "";
  return backendWarn + errHtml + noticeHtml;
}

function renderLegal() {
  return `
    <div class="auth-legal">
      <a href="/terms.html">Terms of Use</a>
      <span aria-hidden="true">&middot;</span>
      <a href="/privacy.html">Privacy Policy</a>
    </div>
  `;
}

function renderPasswordField({ id, label, autocomplete, placeholder, minLength, maxLength, hint }) {
  return `
    <div class="auth-field">
      <label class="auth-label" for="${esc(id)}">${esc(label)}</label>
      <div class="auth-input-wrap">
        <input
          id="${esc(id)}"
          class="auth-input auth-input--with-toggle"
          type="password"
          autocomplete="${esc(autocomplete)}"
          placeholder="${esc(placeholder)}"
          ${minLength ? `minlength="${minLength}"` : ""}
          ${maxLength ? `maxlength="${maxLength}"` : ""}
          required
        />
        <button
          type="button"
          class="auth-pw-toggle"
          data-action="toggle-pw"
          data-target="${esc(id)}"
          aria-label="Show password"
          aria-pressed="false"
        >
          ${EYE_OPEN_SVG}
        </button>
      </div>
      ${hint ? `<span class="auth-hint">${esc(hint)}</span>` : ""}
    </div>
  `;
}

function render() {
  if (!root) return;

  if (state.authenticatedUser) {
    const u = state.authenticatedUser;
    root.innerHTML = `
      <div class="auth-card-head">
        <img src="/icon.svg" alt="Koda Dev" class="auth-card-logo" width="38" height="38" />
        <h2 class="auth-card-title">Session active</h2>
        <p class="auth-card-subtitle">You are signed in to Koda Dev.</p>
      </div>
      ${renderAlerts()}
      <div class="auth-session-box">
        <div class="auth-session-name">${esc(u.displayName || u.name || u.email)}</div>
        <div class="auth-session-email">${esc(u.email || "")}</div>
      </div>
      <div class="auth-form">
        <a href="${esc(state.returnTo)}" class="auth-btn-primary">Open Workspace &rarr;</a>
        <a href="/settings" class="auth-btn-secondary">Account Settings</a>
        <button type="button" class="auth-link-btn" data-action="sign-out" style="margin-top:4px;text-align:center;" ${state.loading ? "disabled" : ""}>
          ${state.loading ? "Signing out…" : "Sign out of this session"}
        </button>
      </div>
      ${renderLegal()}
    `;
    return;
  }

  if (state.mode === "signup") {
    root.innerHTML = `
      <div class="auth-card-head">
        <img src="/icon.svg" alt="Koda Dev" class="auth-card-logo" width="38" height="38" />
        <h2 class="auth-card-title">Create your account</h2>
        <p class="auth-card-subtitle">Provision your isolated Koda Dev workspace.</p>
      </div>
      ${renderAlerts()}
      ${renderGoogleBlock()}
      <form id="koda-signup-form" class="auth-form" novalidate>
        <div class="auth-field">
          <div class="auth-label-row">
            <label class="auth-label" for="signup-name">Full name</label>
            <span class="auth-label-opt">Optional</span>
          </div>
          <input id="signup-name" class="auth-input" type="text" autocomplete="name" value="${esc(state.name)}" placeholder="Ada Lovelace" />
        </div>
        <div class="auth-field">
          <label class="auth-label" for="signup-email">Email address</label>
          <input id="signup-email" class="auth-input" type="email" autocomplete="email" value="${esc(state.email)}" placeholder="you@company.com" required />
        </div>
        ${renderPasswordField({
          id: "signup-password",
          label: "Password",
          autocomplete: "new-password",
          placeholder: "Create a password",
          minLength: 8,
          maxLength: 128,
          hint: "Must be 8–128 characters.",
        })}
        ${renderPasswordField({
          id: "signup-password-confirm",
          label: "Confirm password",
          autocomplete: "new-password",
          placeholder: "Re-enter your password",
          minLength: 8,
          maxLength: 128,
        })}
        <button type="submit" class="auth-btn-primary" ${state.loading ? "disabled" : ""}>
          ${state.loading ? `<span class="auth-spinner" aria-hidden="true"></span><span>Creating account&hellip;</span>` : "Create Account"}
        </button>
      </form>
      <div class="auth-switch-row">
        Already have an account?
        <button type="button" class="auth-link-btn auth-link-btn--strong" data-action="switch-mode" data-mode="login">Sign in</button>
      </div>
      ${renderLegal()}
    `;
    return;
  }

  if (state.mode === "forgot") {
    root.innerHTML = `
      <div class="auth-card-head">
        <img src="/icon.svg" alt="Koda Dev" class="auth-card-logo" width="38" height="38" />
        <h2 class="auth-card-title">Reset your password</h2>
        <p class="auth-card-subtitle">Request a single-use recovery token for your account.</p>
      </div>
      ${!state.emailProviderConfigured ? `<div class="auth-alert auth-alert--warn" role="status">Email delivery is not configured on this backend. Reset requests will report unavailable email delivery cleanly.</div>` : ""}
      ${renderAlerts()}
      <form id="koda-forgot-form" class="auth-form" novalidate>
        <div class="auth-field">
          <label class="auth-label" for="forgot-email">Email address</label>
          <input id="forgot-email" class="auth-input" type="email" autocomplete="email" value="${esc(state.email)}" placeholder="you@company.com" required />
        </div>
        <button type="submit" class="auth-btn-primary" ${state.loading ? "disabled" : ""}>
          ${state.loading ? `<span class="auth-spinner" aria-hidden="true"></span><span>Sending&hellip;</span>` : "Send Reset Instructions"}
        </button>
      </form>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:16px;">
        <button type="button" class="auth-link-btn" data-action="switch-mode" data-mode="login">&larr; Back to sign in</button>
        <button type="button" class="auth-link-btn auth-link-btn--strong" data-action="switch-mode" data-mode="reset">Enter reset token</button>
      </div>
      ${renderLegal()}
    `;
    return;
  }

  if (state.mode === "reset") {
    root.innerHTML = `
      <div class="auth-card-head">
        <img src="/icon.svg" alt="Koda Dev" class="auth-card-logo" width="38" height="38" />
        <h2 class="auth-card-title">Set new password</h2>
        <p class="auth-card-subtitle">Enter your single-use reset token and choose a new password.</p>
      </div>
      ${renderAlerts()}
      <form id="koda-reset-form" class="auth-form" novalidate>
        <div class="auth-field">
          <label class="auth-label" for="reset-token">Reset token</label>
          <input id="reset-token" class="auth-input auth-input--mono" type="text" autocomplete="one-time-code" placeholder="Paste single-use reset token" required />
        </div>
        ${renderPasswordField({
          id: "reset-password",
          label: "New password",
          autocomplete: "new-password",
          placeholder: "New password (8–128 characters)",
          minLength: 8,
          maxLength: 128,
        })}
        ${renderPasswordField({
          id: "reset-password-confirm",
          label: "Confirm new password",
          autocomplete: "new-password",
          placeholder: "Re-enter new password",
          minLength: 8,
          maxLength: 128,
        })}
        <button type="submit" class="auth-btn-primary" ${state.loading ? "disabled" : ""}>
          ${state.loading ? `<span class="auth-spinner" aria-hidden="true"></span><span>Updating&hellip;</span>` : "Reset Password"}
        </button>
      </form>
      <div class="auth-switch-row">
        <button type="button" class="auth-link-btn" data-action="switch-mode" data-mode="login">&larr; Back to sign in</button>
      </div>
      ${renderLegal()}
    `;
    return;
  }

  // Default: Login
  root.innerHTML = `
    <div class="auth-card-head">
      <img src="/icon.svg" alt="Koda Dev" class="auth-card-logo" width="38" height="38" />
      <h2 class="auth-card-title">Welcome back</h2>
      <p class="auth-card-subtitle">Sign in to your Koda Dev workspace.</p>
    </div>
    ${renderAlerts()}
    ${renderGoogleBlock()}
    <form id="koda-login-form" class="auth-form" novalidate>
      <div class="auth-field">
        <label class="auth-label" for="login-email">Email address</label>
        <input id="login-email" class="auth-input" type="email" autocomplete="email" value="${esc(state.email)}" placeholder="you@company.com" required />
      </div>
      <div class="auth-field">
        <div class="auth-label-row">
          <label class="auth-label" for="login-password">Password</label>
          <button type="button" class="auth-link-btn" data-action="switch-mode" data-mode="forgot">Forgot password?</button>
        </div>
        <div class="auth-input-wrap">
          <input
            id="login-password"
            class="auth-input auth-input--with-toggle"
            type="password"
            autocomplete="current-password"
            placeholder="Enter your password"
            required
          />
          <button
            type="button"
            class="auth-pw-toggle"
            data-action="toggle-pw"
            data-target="login-password"
            aria-label="Show password"
            aria-pressed="false"
          >
            ${EYE_OPEN_SVG}
          </button>
        </div>
      </div>
      <button type="submit" class="auth-btn-primary" ${state.loading ? "disabled" : ""}>
        ${state.loading ? `<span class="auth-spinner" aria-hidden="true"></span><span>Signing in&hellip;</span>` : "Sign In"}
      </button>
    </form>
    <div class="auth-switch-row">
      New to Koda Dev?
      <button type="button" class="auth-link-btn auth-link-btn--strong" data-action="switch-mode" data-mode="signup">Create an account</button>
    </div>
    ${renderLegal()}
  `;
}

function captureCurrentInputs() {
  const emailEl =
    document.getElementById("login-email") ||
    document.getElementById("signup-email") ||
    document.getElementById("forgot-email");
  if (emailEl) state.email = emailEl.value.trim();

  const nameEl = document.getElementById("signup-name");
  if (nameEl) state.name = nameEl.value.trim();
}

function focusPrimaryInput() {
  setTimeout(() => {
    const el =
      document.getElementById("login-email") ||
      document.getElementById("signup-name") ||
      document.getElementById("forgot-email") ||
      document.getElementById("reset-token");
    el?.focus();
  }, 20);
}

root?.addEventListener("click", async (e) => {
  const toggleBtn = e.target.closest("[data-action='toggle-pw']");
  if (toggleBtn) {
    const targetId = toggleBtn.dataset.target;
    const input = targetId ? document.getElementById(targetId) : null;
    if (input) {
      const showing = input.type === "text";
      input.type = showing ? "password" : "text";
      toggleBtn.setAttribute("aria-pressed", showing ? "false" : "true");
      toggleBtn.setAttribute("aria-label", showing ? "Show password" : "Hide password");
      toggleBtn.innerHTML = showing ? EYE_OPEN_SVG : EYE_CLOSED_SVG;
    }
    return;
  }

  const switchBtn = e.target.closest("[data-action='switch-mode']");
  if (switchBtn) {
    captureCurrentInputs();
    state.mode = switchBtn.dataset.mode || "login";
    state.error = "";
    state.notice = "";
    render();
    focusPrimaryInput();
    return;
  }

  const googleBtn = e.target.closest("[data-action='google-login']");
  if (googleBtn) {
    if (!state.googleConfigured || state.loading) return;
    kodaAPI.startGoogleLogin(state.returnTo);
    return;
  }

  const signOutBtn = e.target.closest("[data-action='sign-out']");
  if (signOutBtn) {
    if (state.loading) return;
    state.loading = true;
    state.error = "";
    render();
    try {
      await kodaAPI.logout();
      state.authenticatedUser = null;
      state.mode = "login";
      state.notice = "You have been signed out.";
    } catch (err) {
      state.error = err.message || "Unable to sign out.";
    } finally {
      state.loading = false;
      render();
      focusPrimaryInput();
    }
  }
});

root?.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (state.loading) return;

  const formId = e.target?.id;

  if (formId === "koda-login-form") {
    const email = document.getElementById("login-email")?.value?.trim() || "";
    const password = document.getElementById("login-password")?.value || "";
    state.email = email;

    if (!isValidEmail(email)) {
      state.error = "Enter a valid email address.";
      render();
      document.getElementById("login-email")?.focus();
      return;
    }
    if (!password) {
      state.error = "Enter your password.";
      render();
      document.getElementById("login-password")?.focus();
      return;
    }

    state.loading = true;
    state.error = "";
    state.notice = "";
    render();

    try {
      await kodaAPI.loginNative({ email, password });
      try { localStorage.removeItem("koda_google_user"); } catch (_) {}
      window.location.assign(state.returnTo);
    } catch (err) {
      state.loading = false;
      state.error = err.message || "Invalid email or password.";
      render();
      document.getElementById("login-password")?.focus();
    }
    return;
  }

  if (formId === "koda-signup-form") {
    const displayName = document.getElementById("signup-name")?.value?.trim() || "";
    const email = document.getElementById("signup-email")?.value?.trim() || "";
    const password = document.getElementById("signup-password")?.value || "";
    const confirmPassword = document.getElementById("signup-password-confirm")?.value || "";
    state.name = displayName;
    state.email = email;

    if (!isValidEmail(email)) {
      state.error = "Enter a valid email address.";
      render();
      document.getElementById("signup-email")?.focus();
      return;
    }
    if (password.length < 8 || password.length > 128) {
      state.error = "Password must be between 8 and 128 characters.";
      render();
      document.getElementById("signup-password")?.focus();
      return;
    }
    if (password !== confirmPassword) {
      state.error = "Passwords do not match.";
      render();
      document.getElementById("signup-password-confirm")?.focus();
      return;
    }

    state.loading = true;
    state.error = "";
    state.notice = "";
    render();

    try {
      await kodaAPI.registerNative({ email, password, displayName });
      try { localStorage.removeItem("koda_google_user"); } catch (_) {}
      window.location.assign(state.returnTo);
    } catch (err) {
      state.loading = false;
      state.error = err.message || "Unable to create account with the provided details.";
      render();
    }
    return;
  }

  if (formId === "koda-forgot-form") {
    const email = document.getElementById("forgot-email")?.value?.trim() || "";
    state.email = email;
    if (!isValidEmail(email)) {
      state.error = "Enter a valid email address.";
      render();
      document.getElementById("forgot-email")?.focus();
      return;
    }

    state.loading = true;
    state.error = "";
    state.notice = "";
    render();

    try {
      const res = await kodaAPI.requestPasswordReset(email);
      state.loading = false;
      state.notice = res.message || "If an account matches this email, recovery instructions have been dispatched.";
      render();
    } catch (err) {
      state.loading = false;
      state.error = err.message || "Password recovery is unavailable.";
      render();
    }
    return;
  }

  if (formId === "koda-reset-form") {
    const token = document.getElementById("reset-token")?.value?.trim() || "";
    const newPassword = document.getElementById("reset-password")?.value || "";
    const confirmPassword = document.getElementById("reset-password-confirm")?.value || "";

    if (!token) {
      state.error = "Enter your password reset token.";
      render();
      document.getElementById("reset-token")?.focus();
      return;
    }
    if (newPassword.length < 8 || newPassword.length > 128) {
      state.error = "New password must be between 8 and 128 characters.";
      render();
      document.getElementById("reset-password")?.focus();
      return;
    }
    if (newPassword !== confirmPassword) {
      state.error = "Passwords do not match.";
      render();
      document.getElementById("reset-password-confirm")?.focus();
      return;
    }

    state.loading = true;
    state.error = "";
    state.notice = "";
    render();

    try {
      await kodaAPI.confirmPasswordReset({ token, newPassword });
      state.loading = false;
      state.mode = "login";
      state.notice = "Password updated and prior sessions revoked. Sign in with your new password.";
      render();
      focusPrimaryInput();
    } catch (err) {
      state.loading = false;
      state.error = err.message || "Reset token is invalid or has expired.";
      render();
    }
  }
});

async function init() {
  try {
    const status = await kodaAPI.getAuthStatus();
    const nativeAuth = status?.nativeAuth || {};
    const googleAuth = status?.googleAuth || {};

    state.googleConfigured = !!(status?.configured ?? googleAuth.configured);
    state.emailProviderConfigured = !!(status?.emailProviderConfigured ?? nativeAuth.emailProviderConfigured);
    state.canonicalBackendRequired = !!(status?.canonicalBackendRequired ?? nativeAuth.canonicalBackendRequired);

    if (status?.authenticated && (status?.user || status?.profile)) {
      state.authenticatedUser = status.user || status.profile;
    } else if (nativeAuth.authenticated && nativeAuth.user) {
      state.authenticatedUser = nativeAuth.user;
    } else if (googleAuth.authenticated && googleAuth.user) {
      state.authenticatedUser = googleAuth.user;
    }
  } catch (err) {
    state.error = err.message || "Unable to reach Koda authentication service.";
  }

  render();
  if (!state.authenticatedUser) {
    focusPrimaryInput();
  }
}

init();
