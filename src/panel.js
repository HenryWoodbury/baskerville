// Settings panel generated from the schema; it reads and writes only through config.

import { SCHEMA } from "./config.js";

export function createPanel(root, button, config) {
  const fields = new Map();
  const groups = new Map();

  for (const [key, s] of Object.entries(SCHEMA)) {
    if (!groups.has(s.group)) {
      const set = document.createElement("fieldset");
      set.innerHTML = `<legend>${s.group}</legend>`;
      root.append(set);
      groups.set(s.group, set);
    }
    const row = document.createElement("label");
    row.className = "row";
    const name = document.createElement("span");
    name.textContent = s.label;
    let input, output;

    if (s.type === "choice") {
      input = document.createElement("select");
      for (const o of s.options) input.add(new Option(o, o));
    } else {
      input = document.createElement("input");
      input.type = s.type === "toggle" ? "checkbox" : "range";
      if (s.type === "range") {
        Object.assign(input, { min: s.min, max: s.max, step: s.step });
        output = document.createElement("output");
      }
    }
    input.addEventListener(s.type === "range" ? "input" : "change", () => {
      config.set({ [key]: s.type === "toggle" ? input.checked : input.value });
    });
    row.append(name, ...(output ? [output, input] : [input]));
    groups.get(s.group).append(row);
    fields.set(key, { input, output, type: s.type });
  }

  const hint = document.createElement("p");
  hint.className = "hint";
  hint.textContent = "H toggles controls. Space toggles pause and restart.";
  const credits = document.createElement("a");
  credits.href = "credits.html";
  credits.target = "_blank";       // the snow and its settings stay as they are
  credits.textContent = "Credits";
  root.append(hint, credits);

  function sync(values, changed) {
    for (const key of changed) {
      const { input, output, type } = fields.get(key);
      const value = values[key];
      if (type === "toggle") input.checked = value;
      else if (typeof value !== "object") input.value = value;
      else input.selectedIndex = -1;                 // custom letter mix
      if (output) output.value = value;
    }
  }

  button.addEventListener("click", (e) => {
    if (e.detail) button.blur();   // after a mouse click, leave Space free to pause
    root.hidden = !root.hidden;
    button.setAttribute("aria-expanded", String(!root.hidden));
  });
  config.subscribe(sync);
  sync(config.values, fields.keys());
}
