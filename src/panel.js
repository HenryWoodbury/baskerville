// Settings panel generated from the schema; it reads and writes only through config.

import { SCHEMA } from "./config.js";

export function createPanel(root, button, config) {
  const fields = new Map();
  const groups = new Map();

  for (const [key, s] of Object.entries(SCHEMA)) {
    if (s.panel === false) continue;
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
      input.type = "range";
      Object.assign(input, { min: s.min, max: s.max, step: s.step });
      output = document.createElement("output");
    }
    input.addEventListener(s.type === "range" ? "input" : "change", () => {
      config.set({ [key]: input.value });
    });
    row.append(name, ...(output ? [output, input] : [input]));
    groups.get(s.group).append(row);
    fields.set(key, { input, output });
  }

  const footer = document.createElement("footer");
  // New tabs, so the snow and its settings stay as they are.
  const link = (href, text) =>
    Object.assign(document.createElement("a"), { href, textContent: text, target: "_blank" });
  footer.append(
    link("help.html", "Help"), " | ", link("credits.html", "Credits"),
    ` | © ${new Date().getFullYear()}`,
  );
  root.append(footer);

  function sync(values, changed) {
    for (const key of changed) {
      if (!fields.has(key)) continue;
      const { input, output } = fields.get(key);
      input.value = values[key];
      if (output) output.value = values[key];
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
