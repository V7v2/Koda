// settings-service.js — Reactive settings management and live persistence for Koda

import { DEFAULT_SETTINGS, validateSettings } from "./settings-model.js?v=20261111_m16";

function getStorageKey() {
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem("koda_google_user") : null;
    if (raw) {
      const u = JSON.parse(raw);
      if (u && u.sub) return `koda_settings_${u.sub}`;
    }
  } catch (_) {}
  return "koda_settings_v1";
}
const STORAGE_KEY = getStorageKey();
const listeners = new Set();
let currentSettings = null;

export function loadSettings() {
  if (currentSettings) return currentSettings;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      currentSettings = validateSettings(JSON.parse(raw));
    } else {
      currentSettings = validateSettings(DEFAULT_SETTINGS);
    }
  } catch (err) {
    console.warn("[SettingsService] Failed to parse stored settings, using defaults:", err);
    currentSettings = validateSettings(DEFAULT_SETTINGS);
  }

  // Critical: Synchronize appearance.theme with existing active theme from koda-theme-v3 or koda-theme
  try {
    const activeTheme = typeof localStorage !== "undefined" ? (localStorage.getItem("koda-theme-v3") || localStorage.getItem("koda-theme")) : null;
    if (activeTheme === "light" || activeTheme === "dark") {
      currentSettings.appearance = currentSettings.appearance || {};
      currentSettings.appearance.theme = activeTheme;
    }
  } catch (_) {}
  // Sync with active Google session if present
  try {
    const gRaw = typeof window !== "undefined" ? localStorage.getItem("koda_google_user") : null;
    if (gRaw) {
      const gUser = JSON.parse(gRaw);
      if (gUser && gUser.email) {
        currentSettings.account = currentSettings.account || {};
        currentSettings.account.googleConnected = true;
        currentSettings.account.googleEmail = gUser.email;
        if (gUser.name) currentSettings.account.displayName = gUser.name;
        if (gUser.email) currentSettings.account.email = gUser.email;
        if (gUser.picture) currentSettings.account.avatarUrl = gUser.picture;
        currentSettings.account.loginMethod = "google_oidc";
      }
    }
  } catch (_) {}

  applySettingsLive(currentSettings);
  return currentSettings;
}

export function getSettings() {
  if (!currentSettings) return loadSettings();
  return currentSettings;
}

export function saveSettings(partial) {
  const current = getSettings();
  const updated = {};
  for (const [sectionKey, sectionVal] of Object.entries(current)) {
    if (partial[sectionKey]) {
      updated[sectionKey] = { ...sectionVal, ...partial[sectionKey] };
    } else {
      updated[sectionKey] = { ...sectionVal };
    }
  }

  currentSettings = validateSettings(updated);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(currentSettings));
  } catch (err) {
    console.error("[SettingsService] Failed to save settings to localStorage:", err);
  }

  // Sync with active Google session if present
  try {
    const gRaw = typeof window !== "undefined" ? localStorage.getItem("koda_google_user") : null;
    if (gRaw) {
      const gUser = JSON.parse(gRaw);
      if (gUser && gUser.email) {
        currentSettings.account = currentSettings.account || {};
        currentSettings.account.googleConnected = true;
        currentSettings.account.googleEmail = gUser.email;
        if (gUser.name) currentSettings.account.displayName = gUser.name;
        if (gUser.email) currentSettings.account.email = gUser.email;
        if (gUser.picture) currentSettings.account.avatarUrl = gUser.picture;
        currentSettings.account.loginMethod = "google_oidc";
      }
    }
  } catch (_) {}

  applySettingsLive(currentSettings);
  notifyListeners(currentSettings);
  return currentSettings;
}

export function updateSection(sectionKey, data) {
  return saveSettings({ [sectionKey]: data });
}

export function resetSection(sectionKey) {
  if (!DEFAULT_SETTINGS[sectionKey]) return getSettings();
  return saveSettings({ [sectionKey]: DEFAULT_SETTINGS[sectionKey] });
}

export function resetAll() {
  currentSettings = validateSettings(DEFAULT_SETTINGS);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(currentSettings));
  } catch (err) {
    console.error("[SettingsService] Failed to reset settings in localStorage:", err);
  }
  // Sync with active Google session if present
  try {
    const gRaw = typeof window !== "undefined" ? localStorage.getItem("koda_google_user") : null;
    if (gRaw) {
      const gUser = JSON.parse(gRaw);
      if (gUser && gUser.email) {
        currentSettings.account = currentSettings.account || {};
        currentSettings.account.googleConnected = true;
        currentSettings.account.googleEmail = gUser.email;
        if (gUser.name) currentSettings.account.displayName = gUser.name;
        if (gUser.email) currentSettings.account.email = gUser.email;
        if (gUser.picture) currentSettings.account.avatarUrl = gUser.picture;
        currentSettings.account.loginMethod = "google_oidc";
      }
    }
  } catch (_) {}

  applySettingsLive(currentSettings);
  notifyListeners(currentSettings);
  return currentSettings;
}

export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function notifyListeners(settings) {
  for (const fn of listeners) {
    try {
      fn(settings);
    } catch (e) {
      console.error("[SettingsService] Listener error:", e);
    }
  }
}

export function exportSettings() {
  const data = JSON.stringify(getSettings(), null, 2);
  const blob = new Blob([data], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `koda-settings-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function importSettings(jsonString) {
  try {
    const parsed = JSON.parse(jsonString);
    const validated = validateSettings(parsed);
    currentSettings = validated;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(currentSettings));
    // Sync with active Google session if present
  try {
    const gRaw = typeof window !== "undefined" ? localStorage.getItem("koda_google_user") : null;
    if (gRaw) {
      const gUser = JSON.parse(gRaw);
      if (gUser && gUser.email) {
        currentSettings.account = currentSettings.account || {};
        currentSettings.account.googleConnected = true;
        currentSettings.account.googleEmail = gUser.email;
        if (gUser.name) currentSettings.account.displayName = gUser.name;
        if (gUser.email) currentSettings.account.email = gUser.email;
        if (gUser.picture) currentSettings.account.avatarUrl = gUser.picture;
        currentSettings.account.loginMethod = "google_oidc";
      }
    }
  } catch (_) {}

  applySettingsLive(currentSettings);
    notifyListeners(currentSettings);
    return { success: true };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

export function applySettingsLive(settings) {
  if (!settings || typeof document === "undefined") return;

  const root = document.documentElement;
  const app = settings.appearance || {};

  // 1. Theme (dark | light | system)
  let themeVal = app.theme;
  try {
    const active = typeof localStorage !== "undefined" ? (localStorage.getItem("koda-theme-v3") || localStorage.getItem("koda-theme")) : null;
    if (!themeVal && (active === "light" || active === "dark")) {
      themeVal = active;
    }
  } catch (_) {}

  if (themeVal === "system") {
    const isDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    root.setAttribute("data-theme", isDark ? "dark" : "light");
    try {
      localStorage.setItem("koda-theme-v3", "system");
      localStorage.setItem("koda-theme", isDark ? "dark" : "light");
    } catch (_) {}
  } else if (themeVal === "light" || themeVal === "dark") {
    root.setAttribute("data-theme", themeVal);
    try {
      localStorage.setItem("koda-theme-v3", themeVal);
      localStorage.setItem("koda-theme", themeVal);
    } catch (_) {}
  }

  // 2. Accent Color
  const accents = {
    silver: "#e7e9ee",
    kiln: "#D9411E",
    moss: "#3F5B3A",
    ochre: "#C9962B",
    cyan: "#00d2ff",
  };
  const accentVal = accents[app.accentColor] || accents.silver;
  root.style.setProperty("--accent-primary", accentVal);

  // 3. Density
  if (app.density === "compact") {
    root.style.setProperty("--space-row", "6px");
    root.style.setProperty("--density-scale", "0.92");
    root.classList.add("density-compact");
    root.classList.remove("density-comfortable");
  } else {
    root.style.setProperty("--space-row", "12px");
    root.style.setProperty("--density-scale", "1.0");
    root.classList.add("density-comfortable");
    root.classList.remove("density-compact");
  }

  // 4. Font Size
  if (app.fontSize) {
    root.style.setProperty("--base-font-size", `${app.fontSize}px`);
  }

  // 5. Font Family
  if (app.fontFamily === "IBM Plex Mono") {
    root.style.setProperty("--font-primary", "var(--font-mono)");
  } else if (app.fontFamily === "Inter") {
    root.style.setProperty("--font-primary", "Inter, -apple-system, sans-serif");
  } else {
    root.style.setProperty("--font-primary", "var(--font-display)");
  }

  // 6. Reduced Motion / Animations
  if (app.animations === "off" || app.animations === "reduced") {
    root.classList.add("reduce-motion");
  } else {
    root.classList.remove("reduce-motion");
  }

  // 7. Message Width
  const widths = {
    narrow: "680px",
    standard: "820px",
    wide: "1040px",
    full: "100%",
  };
  root.style.setProperty("--feed-max-width", widths[app.messageWidth] || "820px");
}
