// The panel and its views: what opens, what hides, and where focus goes.

import { cssFont } from "./fonts.js";

// The footer switches the panel between its views, and closing it returns to the first.
export function setupViews(panel) {
  const title = panel.querySelector("h2");
  const views = [...panel.querySelectorAll(".box-body")];
  const footer = Object.assign(document.createElement("div"), { className: "box-footer" });
  const links = views.map((view) => {
    const link = blurAfterMouse(Object.assign(document.createElement("button"),
      { type: "button", textContent: view.dataset.title }));
    link.addEventListener("click", () => show(view));
    footer.append(...(footer.hasChildNodes() ? [" | ", link] : [link]));
    return link;
  });

  function show(current) {
    title.textContent = current.dataset.title;
    views.forEach((view, i) => {
      view.classList.toggle("current", view === current);
      if (view === current) links[i].setAttribute("aria-current", "page");
      else links[i].removeAttribute("aria-current");
    });
  }

  panel.append(footer);
  show(views[0]);
  // Hiding the controls only puts the panel away, so it comes back on the same view.
  panel.addEventListener("toggle", () => {
    if (!panel.matches(":popover-open") && !controlsHidden()) show(views[0]);
  });

  panel.querySelector(".year").textContent = new Date().getFullYear();
  for (const heading of panel.querySelectorAll("[data-font]")) {
    heading.style.font = cssFont(heading.dataset.font, 18);
  }
}

let putAway = false;             // the panel was open when the controls were hidden

export const controlsHidden = () => document.body.classList.contains("bare");

// Hides or shows the eye button and the panel.
// A hidden panel is closed, so a click on the snow can't dismiss what you can't see.
export function toggleControls() {
  const panel = document.getElementById("panel");
  if (document.body.classList.toggle("bare")) {
    putAway = panel.matches(":popover-open");
    if (putAway) panel.hidePopover();
  } else if (putAway) {
    panel.showPopover();
  }
}

// Works the eye button unless `H` has hidden it; focus follows into the panel.
export function toggleSettings() {
  if (controlsHidden()) return;
  document.getElementById("panel-toggle").click();
  const panel = document.getElementById("panel");
  if (panel.matches(":popover-open")) panel.focus();
}

// After a mouse click, focus is let go, leaving Space free to pause.
export function blurAfterMouse(target, focused = target) {
  target.addEventListener("click", (e) => {
    if (e.detail) focused.blur();
  });
  return target;
}
