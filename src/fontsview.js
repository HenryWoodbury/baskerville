// The Fonts view: each family's typeface, and the fonts added to Custom.

import {
  FAMILIES, fontFromLink, fontStack, isBuiltIn, isIcon, linkGoogle, loadFont, PICKS,
} from "./fonts.js";
import { checkRow } from "./panel.js";

const EXAMPLE = "https://fonts.google.com/specimen/Lobster";

const element = (tag, props) => Object.assign(document.createElement(tag), props);

function section(title) {
  const part = element("section");
  const id = `fonts-${title.toLowerCase().replaceAll(" ", "-")}`;   // an id has no spaces
  const heading = element("h3", { id, textContent: title });
  part.setAttribute("role", "group");
  part.setAttribute("aria-labelledby", heading.id);
  part.append(heading);
  return part;
}

export function createFontsView(root, config) {
  // The radio button that makes `name` its family's typeface, set in that face unless icons.
  function choice(family, name) {
    const key = PICKS[family];
    const [label, radio] = checkRow(name, "radio");
    Object.assign(radio, { name: key, value: name });
    radio.addEventListener("change", () => config.set({ [key]: name }));
    if (!isIcon(name)) label.style.fontFamily = fontStack(name);
    return label;
  }

  for (const [family, names] of Object.entries(FAMILIES)) {
    const part = section(family);
    part.append(...names.map((name) => choice(family, name)));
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
    ", copy a font’s page link, and add it here. The selected font is offered under Typeface in Settings.",
  );
  custom.append(list, form, error, browse);
  root.append(custom);

  const isListed = (name) => isBuiltIn(name) || config.values.customFonts.includes(name);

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
    config.set({ customFonts: [...config.values.customFonts, name], customFont: name });
    if (field.value === text) field.value = "";
  });

  function entry(name) {
    linkGoogle(name).catch(console.warn);    // so the name shows in its own face
    const item = element("li");
    const remove = element("button", { type: "button", textContent: "Remove" });
    remove.setAttribute("aria-label", `Remove ${name}`);
    remove.addEventListener("click", (e) => {
      config.set({ customFonts: config.values.customFonts.filter((n) => n !== name) });
      if (!e.detail) field.focus();        // the button is gone; keep the keyboard here
    });
    item.append(choice("Custom", name, name), remove);
    return item;
  }

  function sync(values, changed) {
    if (changed.has("customFonts")) list.replaceChildren(...values.customFonts.map(entry));
    for (const radio of root.querySelectorAll("input[type=radio]")) {
      radio.checked = values[radio.name] === radio.value;
    }
  }

  config.subscribe(sync);
  sync(config.values, new Set(["customFonts"]));
}
