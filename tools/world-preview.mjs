import { readFileSync, writeFileSync } from 'fs'; import { makeWorld, bake } from '../shared/world.js';
const mod = new WebAssembly.Module(readFileSync('assets/gen.wasm'));
for (const a of process.argv.slice(2)) { const [seed, th] = a.split(':'); let t = performance.now(); const W = makeWorld(+seed, th); const t1 = performance.now() - t; t = performance.now();
  const imp = new Proxy({}, { get: () => new Proxy({}, { get: () => () => 0 }) }); const b = bake(new WebAssembly.Instance(mod, imp), W);
  let lo = 1e9, hi = -1e9; for (const v of b.h) { if (v < lo) lo = v; if (v > hi) hi = v; }
  console.log(seed, W.name, W.theme, W.length + 'm', 'plan', t1 | 0, 'ms bake', performance.now() - t | 0, 'ms', 'loops', W.loops.length, 'walls', W.walls.length, 'ramps', W.ramps.length, 'pads', W.pads.length, 'lake', !!W.lake, W.sec.map(s => s[0]).join(), lo.toFixed(1), hi.toFixed(1));
  writeFileSync(`/tmp/w${seed}.h`, Buffer.from(b.h.buffer)); writeFileSync(`/tmp/w${seed}.m`, b.mask); writeFileSync(`/tmp/w${seed}.json`, JSON.stringify(W)); }
