// Repeatable randomness for tests; SEED picks the sequence. Import this first.
const base = Number(process.env.SEED ?? 1);
let seed = base;

export const reseed = () => { seed = base; };

Math.random = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
