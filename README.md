# Baskerville

A canvas game of letters falling like snow. So far it has the snow only.

## Run

```bash
python3 -m http.server 8137
```

Open <http://localhost:8137>. `H` toggles controls. `Space` toggles pause and restart.

Dragging the snow with a mouse or finger changes the weather:

- left or right: wind leaning and strength; holding still mid-drag calms the wind
- down or up: faster or slower fall
- circles: larger (clockwise) or smaller (counterclockwise) eddies

## Settings

Every setting is listed in `src/config.js`, with its range and default. Change them in any of
three ways:

- the **Mood** panel
- the URL: `?current=squall&count=600&theme=day`
- code or the browser console:

```js
baskerville.set({ current: "gusts", wind: 2, mix: { a: 3, b: 1 } });
baskerville.drive((seconds) => ({ intensity: 1 + 0.8 * Math.sin(seconds / 20) }));
baskerville.drive(null);
```

Currents (`calm`, `breeze`, `eddies`, `gusts`, `squall`) are profiles in `CURRENTS`.
Letter mixes are weight maps in `MIXES`, set by URL or code rather than in the panel.

`count` is how many letters the sky holds. `intensity` is how hard it snows: 1 fills the sky
to `count`, lower is sparser, higher refills faster.

Sky choices:

- `night` and `day`
- `system`: night in dark mode, day in light mode
- `dynamic`: day, twilight or night by the height of the sun, with location estimated from the
  time zone. `?theme=twilight` previews twilight.

## Legibility

The farthest letters are never smaller than 24px. Their opacity never drops below what gives
3:1 contrast with the sky, whatever the `farAlpha` setting says.

## Fonts

Baskerville (Google's "Baskervville", the default), Libre Baskerville, Castoro and Cormorant
Garamond, all from Google Fonts under the SIL Open Font License, self-hosted in `fonts/` beside
their licenses. The makers are credited in the Credits box in `index.html`.
Faces with a smaller x-height than the default are scaled up to match it.
To add a face, put its two subset files in `fonts/` and add a line to `FONTS` in `src/fonts.js`.
