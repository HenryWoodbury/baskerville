import { createConfig, CURRENTS } from "./config.js";
import { DEFAULT_FONT, loadFont, registerFonts } from "./fonts.js";
import { createWind, Z_SCALE } from "./wind.js";
import { createFlurry } from "./flurry.js";
import { createRenderer } from "./render.js";
import { createPanel } from "./panel.js";
import { noise3 } from "./noise.js";
import { applyTheme, onSkyChange, saveChoice } from "./theme.js";

const MAX_DT = 1 / 30;
const PREWARM_SECONDS = 26;      // open mid-snowfall rather than on an empty sky

const canvas = document.getElementById("sky");
const config = createConfig(Object.fromEntries(new URLSearchParams(location.search)));
const view = { width: 0, height: 0 };
const wind = createWind(config);
const flurry = createFlurry(config, wind, view);
const renderer = createRenderer(canvas, config, view);
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

let paused = false;
let director = null;             // (seconds, settings) => patch, for algorithmic control
let clock = 0;

// Slow swells around the chosen settings, applied beside them so the controls stay yours.
const calmSky = { intensity: 1, wind: 1, lean: 0 };
function weather() {
  if (!config.values.weather) return calmSky;
  const swell = (seed, rate) => noise3(clock * rate, seed, 0.5) * 1.6;
  return {
    intensity: Math.max(0, 1 + swell(11, 0.04)),
    wind: Math.max(0, 1 + 0.8 * swell(23, 0.06)),
    lean: swell(37, 0.03),
  };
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
  const sky = weather();
  const depth = config.values.depth;
  const bounds = { halfW: view.width / 2, halfH: view.height / 2, depth: (depth - 1) * Z_SCALE };
  wind.step(dt, bounds, sky);
  flurry.step(dt, sky);
}

function applySettings(values, changed) {
  if (changed.has("theme")) {
    applyTheme(values.theme);
    saveChoice(values.theme);
  }
  if (changed.has("mix") || changed.has("capitals")) flurry.reletter();
  if (changed.has("depth")) flurry.redepth();
  if (changed.has("font")) useFont();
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
  saveChoice(config.values.theme);
  registerFonts();
  // The default is also the fallback and size reference; without it, serif stands in.
  await loadFont(DEFAULT_FONT).catch(console.warn);
  renderer.resize();
  await useFont();
  config.subscribe(applySettings);
  createPanel(document.getElementById("panel"), document.getElementById("panel-toggle"), config);
  for (let t = 0; t < PREWARM_SECONDS; t += MAX_DT) advance(MAX_DT);

  addEventListener("resize", renderer.resize);
  onSkyChange(() => {
    applyTheme(config.values.theme);
    renderer.invalidate();
  });
  addEventListener("keydown", (e) => {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.target.matches("select")) return;
    if (e.key === "h" || e.key === "H") document.body.classList.toggle("bare");
    // Space keeps its usual job on buttons and checkboxes.
    if (e.code === "Space" && !e.target.matches("button, [type=checkbox]")) {
      e.preventDefault();
      paused = !paused;
    }
  });

  window.baskerville = {
    set: config.set,
    get: config.get,
    subscribe: config.subscribe,
    drive: (fn) => { director = fn; },
    currents: CURRENTS,
    stats: () => ({ letters: flurry.letters.length, frameMs: +frameMs.toFixed(2) }),
  };

  let last = performance.now();
  let frameMs = 0;
  function frame(now) {
    // A frame's timestamp can precede `last` on the first call, so never step backwards.
    const dt = Math.max(0, Math.min((now - last) / 1000, MAX_DT));
    last = now;
    const began = performance.now();
    if (!paused) advance(reducedMotion.matches ? dt * 0.4 : dt);
    renderer.draw(flurry.letters);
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
