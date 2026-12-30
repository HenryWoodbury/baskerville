// Settings panel generated from the schema; it reads and writes only through config.

import { SCHEMA } from "./config.js";
import { blurAfterMouse, controlsHidden } from "./controls.js";

export function createPanel(root, button, config) {
  const body = root.querySelector("#settings");
  const fields = new Map();
  const groups = new Map();

  for (const [key, s] of Object.entries(SCHEMA)) {
    if (s.panel === false) continue;
    if (!groups.has(s.group)) {
      const set = document.createElement("fieldset");
      set.innerHTML = `<legend>${s.group}</legend>`;
      body.append(set);
      groups.set(s.group, set);
    }
    if (s.type === "toggle") {
      const [label, box] = checkRow(s.label);
      box.addEventListener("change", () => config.set({ [key]: box.checked }));
      groups.get(s.group).append(label);
      fields.set(key, { input: box });
      continue;
    }
    const row = document.createElement("div");
    row.className = "row";
    const id = `set-${key}`;
    const name = Object.assign(document.createElement("label"), { htmlFor: id, textContent: s.label });
    let input, readout;

    if (s.type === "choice") {
      input = document.createElement("select");
      for (const o of s.options) input.add(new Option(o, o));
    } else {
      input = document.createElement("input");
      input.type = "range";
      Object.assign(input, { min: s.min, max: s.max, step: s.step });
      // The slider speaks its own value.
      readout = Object.assign(document.createElement("span"), { className: "value" });
      readout.setAttribute("aria-hidden", "true");
    }
    input.id = id;
    input.addEventListener(s.type === "range" ? "input" : "change", () => {
      config.set({ [key]: input.value });
    });
    row.append(name, ...(readout ? [readout, input] : [input]));
    groups.get(s.group).append(row);
    fields.set(key, { input, readout });
  }

  keepOpen(root, groups.get("Appearance"));

  function sync(values, changed) {
    for (const key of changed) {
      if (!fields.has(key)) continue;
      const { input, readout } = fields.get(key);
      if (input.type === "checkbox") input.checked = values[key];
      else input.value = values[key];
      if (readout) readout.textContent = values[key];
    }
  }

  blurAfterMouse(button);
  config.subscribe(sync);
  sync(config.values, fields.keys());
}

// A labeled checkbox.
function checkRow(text) {
  const label = document.createElement("label");
  label.className = "check";
  const box = Object.assign(document.createElement("input"), { type: "checkbox" });
  label.append(box, text);
  blurAfterMouse(label, box);
  return [label, box];
}

// A locked panel is a manual popover, which clicks elsewhere and Esc leave open.
function keepOpen(root, group) {
  const body = group.parentElement;          // the part of the panel that scrolls
  const [label, box] = checkRow("Keep open");
  group.append(label);

  const lock = (on) => {
    box.checked = on;
    root.popover = on ? "manual" : "auto";   // changing this closes the panel
  };
  lock(false);                               // a reload can restore a stale tick
  box.addEventListener("change", () => {
    const scrolled = body.scrollTop, focused = document.activeElement === box;
    lock(box.checked);
    root.showPopover();
    body.scrollTop = scrolled;
    if (focused) box.focus();
  });
  // Closing the panel unlocks it; hiding the controls only puts it away for a while.
  root.addEventListener("toggle", () => {
    if (box.checked && !root.matches(":popover-open") && !controlsHidden()) {
      lock(false);
    }
  });
}
