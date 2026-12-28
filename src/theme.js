// The chosen sky, applied to a page's text and remembered for the credits page.

import { darkScheme, resolveTheme, THEMES } from "./config.js";

const STORAGE_KEY = "baskerville.theme";

export function applyTheme(choice) {
  const theme = resolveTheme(choice);
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.setProperty("--ink", THEMES[theme].ink);
  return THEMES[theme];
}

// Storage can be blocked, in which case the other page just uses the default.
export function saveChoice(choice) {
  try { localStorage.setItem(STORAGE_KEY, choice); } catch {}
}

export function savedChoice() {
  try { return localStorage.getItem(STORAGE_KEY); } catch { return null; }
}

// Calls back when the sky may have changed: device mode, another tab, or the sun moving on.
export function onSkyChange(fn) {
  darkScheme()?.addEventListener("change", fn);
  setInterval(fn, 60_000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) fn(); });
  addEventListener("storage", (e) => { if (e.key === STORAGE_KEY) fn(); });
}
