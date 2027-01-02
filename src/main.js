import { createConfig, CURRENTS, facesInUse } from "./config.js";
import { DEFAULT_FONT, LISTS, loadFont, registerFonts } from "./fonts.js";
import { createFontsView } from "./fontsview.js";
import { createWorld } from "./world.js";
import { createRenderer } from "./render.js";
import { createPanel } from "./panel.js";
import { applyTheme, onSkyChange } from "./theme.js";
import { blurAfterMouse, setupViews, toggleControls, toggleSettings } from "./controls.js";
import { attachGestures } from "./gestures.js";

const MAX_DT = 1 / 30;
const PREWARM_SECONDS = 26;      // open mid-snowfall rather than on an empty sky
const SAVED_FONTS = "baskerville.customFonts";

const canvas = document.getElementById("sky");
// The URL outranks the custom fonts this browser has saved.
const config = createConfig({ ...savedFonts(), ...Object.fromEntries(new URLSearchParams(location.search)) });
const view = { width: 0, height: 0 };
const world = createWorld(config, view);
const { bank, flurry } = world;
const renderer = createRenderer(canvas, config, view);
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const pauseButton = document.getElementById("pause-toggle");

let paused = false;
let director = null;             // (seconds, settings) => patch, for algorithmic control
let clock = 0;

// The button shows and names what pressing it does next.
function setPaused(on) {
  paused = on;
  pauseButton.toggleAttribute("data-paused", on);
  pauseButton.setAttribute("aria-label", on ? "Resume" : "Pause");
}

// A failing director is dropped, so it can't freeze the snow.
function direct() {
  if (!director) return;
  try {
    config.set(director(clock, config.get()) ?? {});
  } catch (error) {
    director = null;
    console.error("baskerville: drive() stopped after an error", error);
  }
}

function advance(dt) {
  if (!view.width || !view.height) return;
  clock += dt;
  direct();
  world.step(dt);
}

function applySettings(values, changed) {
  if (changed.has("theme")) {
    applyTheme(values.theme);
  }
  if (changed.has("customFonts")) saveFonts(values.customFonts);
  if (["family", "font", ...Object.values(LISTS)].some((key) => changed.has(key))) useFaces();
  if (["theme", "minSize", "depth"].some((k) => changed.has(k))) renderer.invalidate();
}

// Loads the chosen faces, then draws with them unless the choice has moved on meanwhile.
async function useFaces() {
  const names = facesInUse(config.values);
  const results = await Promise.allSettled(names.map(loadFont));
  if (facesInUse(config.values).join() !== names.join()) return;
  const ready = names.filter((_, i) => results[i].status === "fulfilled");
  const failed = names.filter((name) => !ready.includes(name));
  results.forEach((r) => r.reason && console.warn(r.reason));
  const drawn = ready.length ? ready : [DEFAULT_FONT];
  renderer.setFaces(drawn);
  world.setFaces(drawn);
  showNotice(failed.length ? `These fonts did not load: ${failed.join(", ")}.` : "");
}

// Storage can be switched off, in which case custom fonts last only as long as the page.
function savedFonts() {
  try {
    const names = JSON.parse(localStorage.getItem(SAVED_FONTS));
    return Array.isArray(names) ? { customFonts: names } : {};
  } catch {
    return {};
  }
}

function saveFonts(names) {
  try {
    localStorage.setItem(SAVED_FONTS, JSON.stringify(names));
  } catch (error) {
    console.warn(error);
  }
}

async function start() {
  applyTheme(config.values.theme); // first, so a startup error notice is readable
  registerFonts();
  setupViews(document.getElementById("panel"));
  // The default is also the fallback and size reference; without it, serif stands in.
  await loadFont(DEFAULT_FONT).catch(console.warn);
  renderer.resize();
  await useFaces();
  config.subscribe(applySettings);
  createPanel(document.getElementById("panel"), document.getElementById("panel-toggle"), config);
  createFontsView(document.getElementById("fonts"), config);
  for (let t = 0; t < PREWARM_SECONDS; t += MAX_DT) advance(MAX_DT);

  attachGestures(canvas, config);
  blurAfterMouse(pauseButton).addEventListener("click", () => setPaused(!paused));
  blurAfterMouse(document.getElementById("restart")).addEventListener("click", () => {
    world.restart();
    setPaused(false);          // a paused empty sky would stay empty
  });
  addEventListener("resize", renderer.resize);
  onSkyChange(() => {
    applyTheme(config.values.theme);
    renderer.invalidate();
  });
  addEventListener("keydown", (e) => {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.target.matches("select, input[type=text]")) return;
    if (e.key === "h" || e.key === "H") toggleControls();
    if (e.key === "m" || e.key === "M") toggleSettings();
    // Space is left alone while focus is on a button, a checkbox, or in a reading view.
    if (e.code === "Space" && !e.target.closest?.("button, .check, .reading")) {
      e.preventDefault();
      setPaused(!paused);
    }
  });

  window.baskerville = {
    set: config.set,
    get: config.get,
    subscribe: config.subscribe,
    drive: (fn) => { director = fn; },
    currents: CURRENTS,
    stats: () => ({
      letters: flurry.letters.length, resting: bank.count(), frameMs: +frameMs.toFixed(2),
    }),
  };

  let last = performance.now();
  let frameMs = 0;
  function frame(now) {
    // A frame's timestamp can precede `last` on the first call, so never step backwards.
    const dt = Math.max(0, Math.min((now - last) / 1000, MAX_DT));
    last = now;
    const began = performance.now();
    if (!paused) advance(reducedMotion.matches ? dt * 0.4 : dt);
    renderer.draw(flurry.letters, bank.place());
    frameMs += (performance.now() - began - frameMs) * 0.05;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

function showNotice(message) {
  const notice = document.getElementById("notice");
  notice.textContent = message;
  notice.hidden = !message;
}

function showError(error) {
  console.error(error);
  showNotice(`Something went wrong with the snow. ${error.message}`);
}

start().catch(showError);
