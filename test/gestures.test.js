import assert from "node:assert/strict";
import { test } from "node:test";
import { createConfig } from "../src/config.js";
import { attachGestures } from "../src/gestures.js";

// A 1400 x 800 surface with one drag along `points`, left held down.
function drag(points) {
  const on = {};
  const surface = {
    clientWidth: 1400,
    clientHeight: 800,
    addEventListener: (type, fn) => (on[type] = fn),
    setPointerCapture() {},
  };
  const config = createConfig();
  attachGestures(surface, config);
  const event = ([x, y]) => ({ pointerId: 1, isPrimary: true, button: 0, clientX: x, clientY: y });
  on.pointerdown(event(points[0]));
  for (const point of points.slice(1)) on.pointermove(event(point));
  return { values: config.values, release: () => on.pointerup(event(points.at(-1))) };
}

const line = (dx, dy, steps = 40, jitter = 0) => Array.from({ length: steps + 1 }, (_, i) =>
  [700 + (dx * i) / steps + (i % 2) * jitter, 400 + (dy * i) / steps + (i % 2) * jitter]);

const circle = (radius, turns, way = 1) => Array.from({ length: 80 * turns + 1 }, (_, i) => {
  const a = (way * 2 * Math.PI * i) / 80;
  return [700 + radius * Math.cos(a), 400 + radius * Math.sin(a)];
});

const weather = ({ direction, wind, fallSpeed, eddySize }) =>
  ({ direction, wind, fallSpeed, eddySize });
const untouched = weather(createConfig().values);

test("a click, a tiny drag and a diagonal change nothing", () => {
  for (const points of [line(1, 1, 1), line(30, 0), line(250, 230)]) {
    assert.deepEqual(weather(drag(points).values), untouched);
  }
});

test("a sideways swipe sets the side and strength of the wind", () => {
  for (const side of [-1, 1]) {
    const { values } = drag(line(400 * side, 0));
    assert.equal(values.direction, side);
    assert.equal(values.wind, 1.45);
    assert.equal(values.fallSpeed, untouched.fallSpeed);
  }
  assert.equal(drag(line(120, 0)).values.wind, 0.45);
  assert.equal(drag(line(400, 0, 80, 3)).values.direction, 1);
});

test("swiping back to the start leaves no wind", () => {
  assert.equal(drag([...line(300, 0), ...line(300, 0).reverse()]).values.wind, 0);
});

test("holding a sideways swipe calms the wind", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const held = drag(line(300, 0));
  t.mock.timers.tick(600);
  assert.equal(held.values.wind, 0);
});

test("releasing before the hold time keeps the wind", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const swiped = drag(line(300, 0));
  swiped.release();
  t.mock.timers.tick(600);
  assert.ok(swiped.values.wind > 0);
});

test("an up or down swipe changes only the fall speed", () => {
  const down = drag(line(0, 250)).values;
  assert.ok(down.fallSpeed > untouched.fallSpeed);
  assert.equal(down.wind, untouched.wind);
  assert.equal(drag(line(0, -250)).values.fallSpeed, 0.2);
});

test("circling sets the eddy size by how long it lasts, either way round", () => {
  for (const radius of [30, 200]) {
    for (const way of [-1, 1]) {
      const short = drag(circle(radius, 1, way)).values;
      const long = drag(circle(radius, 2, way)).values;
      assert.ok(short.eddySize < long.eddySize);
      assert.deepEqual({ ...weather(long), eddySize: 1 }, untouched);
    }
  }
});
