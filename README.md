# Baskerville

A canvas game of letters falling like snow. So far it has the snow only.

## Run

```bash
python3 -m http.server 8137
```

Open <http://localhost:8137>. The eye button, or `M`, opens and closes the Settings panel. `Space`,
or the button in the panel’s header, pauses and resumes. `H` hides and shows the controls.
The restart button in the panel’s header begins the snowfall again from an empty sky.
The panel’s footer switches between Settings, Fonts, Help, and Credits.

“Keep open”, under Appearance in the Settings panel, locks it open; closing the panel unlocks it.

Swiping the snow with a finger or mouse changes the weather:

- left or right: wind leaning to that side, stronger the longer the swipe; holding still mid-swipe calms it
- down or up: faster or slower fall
- circles, either way: eddy size, larger the longer the circling goes on

## Tests

```sh
node --test test/*.test.js
```

## Accumulation

With “Accumulation” checked, as it is by default, a letter that reaches the bottom settles where
it touches, on a mound at its depth: near, middle or far. Three rules move it after that. A letter
with nothing under it falls. A letter standing too steeply above its neighbors rolls downhill
until friction stops it; “Stickiness” sets how steep a slope it holds. A letter with nothing on
top of it blows off in a strong enough wind, unless higher ground shelters it. A new letter clings
for a second unless something hits it, and a landing jolts the letters around it. Mounds melt from
below, much faster where they stand deep, so a drift wears down.

## Settings

Every setting is listed in `src/config.js`, with its range and default. Change them in any of
three ways:

- the **Settings** panel
- the URL: `?current=squall&count=600&theme=day`
- code or the browser console:

```js
baskerville.set({ current: "gusts", wind: 2, mix: { a: 3, b: 1 } });
baskerville.drive((seconds) => ({ intensity: 1 + 0.8 * Math.sin(seconds / 20) }));
baskerville.drive(null);
```

Currents (`calm`, `breeze`, `eddies`, `gusts`, `squall`) are profiles in `CURRENTS`.
Letter mixes are weight maps in `MIXES`, set by URL or code rather than in the panel.

`count` is how many letters the screen holds. The snowfield is as wide as the screen’s longer side,
so it holds more on a screen taller than it is wide. `intensity` is how hard it snows: 1 fills the sky
to `count`, lower is sparser, higher refills faster.

The sky follows the clock unless another is chosen. Sky choices:

- `night`, `day` and `twilight`
- `soot`: dark letters on a white sky
- `system`: night in dark mode, day in light mode
- `clock`: by the height of the sun, with location estimated from the time zone. Day, then
  civil, nautical and astronomical twilight at six degrees each, then night. The `twilight`
  choice is the nautical phase.

## Legibility

The farthest letters are never smaller than 24px. Their opacity never drops below what gives
3:1 contrast with the sky, whatever the `farAlpha` setting says.

## Fonts

Under Letters, “Family” is Serif, Sans, System, Icons, Custom, or Mix, and “Font” picks one of the
family’s fonts or its own Mix. A Mix gives each of its fonts an equal share of the letters.

- Serif: Baskerville (Google's "Baskervville", the default), Castoro, Cormorant Garamond
- Sans: Jost, Noto Sans, Source Sans 3
- System: Roboto Mono, JetBrains Mono, IBM Plex Mono
- Icons: Material Symbols Rounded and Sharp, showing the icons in `ICONS`
- Custom: fonts added in the Fonts view by their Google Fonts page link

The Fonts view ticks preset fonts in and out of use. Preset fonts are self-hosted in `fonts/` beside
their licenses: SIL Open Font License for the text faces, Apache 2.0 for the icons. Custom fonts
load from Google Fonts in the visitor’s browser, and the list is saved there.

The URL takes `family`, `font`, `serifFonts`, `sansFonts`, `systemFonts`, `iconFonts` and
`customFonts`, with lists separated by commas: `?family=Sans&font=Mix&sansFonts=Jost,Noto+Sans`.

The makers of the preset fonts are credited in the Credits view in `index.html`.
Faces with a smaller x-height than the default are scaled up to match it.
Bold text in the interface uses the Latin subset of Baskervville Bold.

To add a preset, put its two subset files in `fonts/`, then add it to `FONTS` and `FAMILIES` in
`src/fonts.js`.
