import { createConfig, CURRENTS } from "./config.js";
import { DEFAULT_FONT, loadFont, registerFonts } from "./fonts.js";
import { createWind, Z_SCALE } from "./wind.js";
import { createFlurry } from "./flurry.js";
import { createRenderer } from "./render.js";
import { createBank } from "./bank.js";
import { createPanel } from "./panel.js";
import { applyTheme, onSkyChange } from "./theme.js";
import { blurAfterMouse, setupEye, setupSheets, toggleControls, toggleMood } from "./sheets.js";
import { attachGestures } from "./gestures.js";
import { fieldWidth } from "./util.js";

const MAX_DT = 1 / 30;
const PREWARM_SECONDS = 26;      // open mid-snowfall rather than on an empty sky

const canvas = document.getElementById("sky");
const config = createConfig(Object.fromEntries(new URLSearchParams(location.search)));
const view = { width: 0, height: 0 };
const wind = createWind(config);
const bank = createBank(config, view);
const flurry = createFlurry(config, wind, view, bank);
const renderer = createRenderer(canvas, config, view);
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const pauseButton = document.getElementById("pause-toggle");
const controlBar = document.getElementById("controls");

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
  const depth = config.values.depth;
  const bounds = { halfW: fieldWidth(view) / 2, halfH: view.height / 2, depth: (depth - 1) * Z_SCALE };
  wind.step(dt, bounds);
  flurry.step(dt);
  bank.step(dt, wind).forEach(flurry.adopt);
}

function applySettings(values, changed) {
  if (changed.has("theme")) {
    applyTheme(values.theme);
  }
  if (changed.has("mix") || changed.has("capitals")) flurry.reletter();
  if (changed.has("depth")) flurry.redepth();
  if (changed.has("depth") || changed.has("minSize")) bank.refit();
  if (changed.has("font")) useFont();
  if (changed.has("showControls")) controlBar.hidden = !values.showControls;
  if (changed.has("showPause")) pauseButton.hidden = !values.showPause;
  if (["theme", "minSize", "depth"].some((k) => changed.has(k))) renderer.invalidate();
}

// Loads the chosen face, then draws with it unless the choice has moved on meanwhile.
async function useFont() {
  const name = config.values.font;
  const loaded = await loadFont(name).then(() => true, (error) => (console.warn(error), false));
  if (config.values.font !== name) return;
  renderer.setFont(name);        // a face that failed falls back, see cssFont
  showNotice(loaded ? "" : `The ${name} font did not load, so a substitute is showing.`);
}

async function start() {
  applyTheme(config.values.theme); // first, so a startup error notice is readable
  registerFonts();
  setupSheets();
  // The default is also the fallback and size reference; without it, serif stands in.
  await loadFont(DEFAULT_FONT).catch(console.warn);
  renderer.resize();
  await useFont();
  config.subscribe(applySettings);
  createPanel(document.getElementById("panel"), document.getElementById("panel-toggle"), config);
  for (let t = 0; t < PREWARM_SECONDS; t += MAX_DT) advance(MAX_DT);

  attachGestures(canvas, config);
  controlBar.hidden = !config.values.showControls;
  pauseButton.hidden = !config.values.showPause;
  blurAfterMouse(pauseButton).addEventListener("click", () => setPaused(!paused));
  setupEye(document.getElementById("eye-toggle"));
  addEventListener("resize", renderer.resize);
  onSkyChange(() => {
    applyTheme(config.values.theme);
    renderer.invalidate();
  });
  addEventListener("keydown", (e) => {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.target.matches("select")) return;
    if (config.values.shortcuts) {
      if (e.key === "h" || e.key === "H") toggleControls("bare");
      if (e.key === "m" || e.key === "M") toggleMood();
    }
    // Space is left alone while focus is on a button, a checkbox, or inside Help or Credits.
    if (e.code === "Space" && !e.target.closest?.("button, .check, .sheet")) {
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
