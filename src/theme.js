// The chosen sky, applied to the page's text.

import { darkScheme, resolveTheme, THEMES } from "./config.js";

export function applyTheme(choice) {
  const theme = resolveTheme(choice);
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.setProperty("--ink", THEMES[theme].ink);
  return THEMES[theme];
}

// Calls back when the sky may have changed: device mode, or the sun moving on.
export function onSkyChange(fn) {
  darkScheme()?.addEventListener("change", fn);
  setInterval(fn, 60_000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) fn(); });
}
