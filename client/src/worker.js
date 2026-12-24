import wasm from '../../assets/gen.wasm'; import { bake } from '../../shared/world.js';
const bytes = Uint8Array.from(atob(wasm.length ? wasm : ''), c => c.charCodeAt(0)); let mod;
const stub = new Proxy({}, { get: () => new Proxy({}, { get: () => () => 0 }) });
onmessage = async e => { try { mod ??= await WebAssembly.compile(bytes); const b = bake(await WebAssembly.instantiate(mod, stub), e.data.W, p => postMessage({ id: e.data.id, p })); postMessage({ id: e.data.id, ...b }, [b.h.buffer, b.mask.buffer]); } catch (x) { postMessage({ id: e.data.id, err: String(x) }); } };
