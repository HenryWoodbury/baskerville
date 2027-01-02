// The Fonts view: which presets each family uses, and the fonts added to Custom.

import { FAMILIES, fontFromLink, FONTS, isIcon, LISTS, loadFont } from "./fonts.js";
import { checkRow } from "./panel.js";

const EXAMPLE = "https://fonts.google.com/specimen/Lobster";

const element = (tag, props) => Object.assign(document.createElement(tag), props);

function section(title) {
  const part = element("section");
  const heading = element("h3", { id: `fonts-${title.toLowerCase()}`, textContent: title });
  part.setAttribute("role", "group");
  part.setAttribute("aria-labelledby", heading.id);
  part.append(heading);
  return part;
}

export function createFontsView(root, config) {
  const boxes = [];
  for (const [family, names] of Object.entries(FAMILIES)) {
    const part = section(family);
    for (const name of names) {
      const [label, box] = checkRow(name);
      if (!isIcon(name)) label.style.fontFamily = `"${FONTS[name].family}"`;
      const key = LISTS[family];
      box.addEventListener("change", () => {
        const others = config.values[key].filter((n) => n !== name);
        config.set({ [key]: box.checked ? [...others, name] : others });
      });
      part.append(label);
      boxes.push({ name, key, box });
    }
    root.append(part);
  }

  const custom = section("Custom");
  const list = element("ul", { className: "custom-fonts" });
  const form = element("form");
  const field = element("input", {
    id: "font-link", type: "text", inputMode: "url", autocomplete: "off", placeholder: EXAMPLE,
  });
  const error = element("p", { id: "font-link-error", role: "alert" });
  field.setAttribute("aria-describedby", error.id);
  form.append(
    element("label", { htmlFor: field.id, textContent: "Google Fonts link" }),
    field,
    element("button", { type: "submit", className: "button", textContent: "Add" }),
  );
  const browse = element("p");
  browse.append(
    element("a", { href: "https://fonts.google.com", target: "_blank", textContent: "Browse Google Fonts" }),
    ", copy a font’s page link, and add it here. To use the fonts you add, choose Custom under Family in Settings.",
  );
  custom.append(list, form, error, browse);
  root.append(custom);

  const isListed = (name) => config.values.customFonts.includes(name) ||
    Object.values(FONTS).some((font) => font.family === name);

  // Shows what is wrong with the link, or nothing.
  function report(message) {
    error.textContent = message;
    field.setAttribute("aria-invalid", Boolean(message));
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const text = field.value;
    const name = fontFromLink(text);
    report("");
    if (!name) return report(`Paste a font’s page link, such as ${EXAMPLE}`);
    if (isListed(name)) return report(`${name} is already listed.`);
    try {
      await loadFont(name);
    } catch (problem) {
      console.warn(problem);
      return report(`${name} could not be loaded from Google Fonts.`);
    }
    config.set({ customFonts: [...config.values.customFonts, name] });
    if (field.value === text) field.value = "";
  });

  function entry(name) {
    const item = element("li");
    const title = element("span", { textContent: name });
    title.style.fontFamily = `"${name}", "Baskervville", serif`;
    const remove = element("button", { type: "button", textContent: "Remove" });
    remove.setAttribute("aria-label", `Remove ${name}`);
    remove.addEventListener("click", (e) => {
      config.set({ customFonts: config.values.customFonts.filter((n) => n !== name) });
      if (!e.detail) field.focus();        // the button is gone; keep the keyboard here
    });
    item.append(title, remove);
    return item;
  }

  function sync(values, changed) {
    for (const { name, key, box } of boxes) {
      box.checked = values[key].includes(name);
      box.disabled = box.checked && values[key].length === 1;    // a family keeps one font
    }
    if (changed.has("customFonts")) list.replaceChildren(...values.customFonts.map(entry));
  }

  config.subscribe(sync);
  sync(config.values, new Set(["customFonts"]));
}
