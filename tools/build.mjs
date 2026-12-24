import { build } from 'esbuild'; import { mkdirSync, readFileSync, writeFileSync, rmSync } from 'fs';
rmSync('dist', { recursive: true, force: true }); mkdirSync('dist', { recursive: true });
const font = w => `@font-face{font-family:"Saira Condensed";font-weight:${w};font-display:swap;src:url(data:font/woff2;base64,${readFileSync(`node_modules/@fontsource/saira-condensed/files/saira-condensed-latin-${w}-normal.woff2`).toString('base64')}) format("woff2")}`;
const css = [500, 700, 900].map(font).join('\n') + readFileSync('client/style.css', 'utf8');
const o = { bundle: true, minify: true, format: 'iife', target: ['safari16', 'chrome100', 'firefox110'], loader: { '.wasm': 'base64' }, legalComments: 'none' };
// The worker is inlined, so the whole game is one script that also runs as a single self-contained page.
const w = await build({ ...o, entryPoints: ['client/src/worker.js'], write: false });
const k = await build({ ...o, entryPoints: ['client/src/game/worklet.js'], write: false });
const m = await build({ ...o, entryPoints: ['client/src/main.js'], write: false, define: { __WORKER__: JSON.stringify(w.outputFiles[0].text), __WORKLET__: JSON.stringify(k.outputFiles[0].text) } });
const js = m.outputFiles[0].text, html = readFileSync('client/index.html', 'utf8');
writeFileSync('dist/game.js', js); writeFileSync('dist/style.css', css); writeFileSync('dist/index.html', html);
writeFileSync('dist/single.html', html.replace('</title>', () => '</title>\n<meta name="claude:search" content="SHAMAL is a 3D monster truck racing game set in a desert that is generated new for every race. The player drives against bots through canyons, dunes, oasis water, loops and wall rides, with boost pads, power-ups, a garage and a knockout mode. Works with touch, keyboard or gamepad. An off-road rally or kart-style racer.">\n<script>window.SHAMAL_SOLO=1</script>').replace('<link rel="stylesheet" href="style.css">', () => `<style>${css}</style>`).replace('<script src="game.js" defer></script>', '').replace('</body>', () => `<script>${js.replaceAll('</script', '<\\/script')}</script></body>`));
console.log('built', (js.length / 1e6).toFixed(2), 'MB js');
