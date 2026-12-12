// Test for the rules the stream look brief puts on the moving background.
// Run from anywhere: node check.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const file = path.join(here, 'index.html');
const failures = [];
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || !detail ? '' : ` (${detail})`}`);
  if (!ok) failures.push(name);
};

if (!fs.existsSync(file)) {
  console.log('FAIL  index.html exists');
  process.exit(1);
}
const html = fs.readFileSync(file, 'utf8');
const bytes = fs.readFileSync(file);
check('file is UTF-8 without a byte-order mark', !(bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf));

// One file, nothing from outside.
const srcs = [...html.matchAll(/\b(?:src|href)\s*=\s*["']([^"']+)["']/gi)].map((m) => m[1]);
check('no outside src or href', srcs.every((s) => !/https?:/i.test(s) && !/^\/\//.test(s)), srcs.join(' '));
check('no link, import or fetch to the web', !/<link\b|@import|url\(\s*["']?https?:|fetch\(|XMLHttpRequest|new\s+Worker/i.test(html));
check('no font is requested', !/fonts\.googleapis|@font-face/i.test(html));

// The shader.
const shaders = [...html.matchAll(/#version\s+300\s+es([\s\S]*?)(?:`|<\/script>)/g)].map((m) => m[1]);
check('shaders are WebGL2 (GLSL ES 3.00)', shaders.length >= 2, String(shaders.length));
const loops = shaders.map((s) => (s.match(/\bfor\s*\(/g) || []).length);
check('the fragment shader has one loop only', loops[1] === 1, String(loops[1]));
const loopHead = (shaders[1] || '').match(/\bfor\s*\(\s*int\s+\w+\s*=\s*0\s*;\s*\w+\s*<\s*(\d+)/);
check('that loop is bounded by six octaves', !!loopHead && Number(loopHead[1]) <= 6, loopHead ? loopHead[1] : 'none');
check('the vertex shader has no loop', loops[0] === 0, String(loops[0]));
check('draws one full-screen triangle', /gl\.drawArrays\s*\(\s*gl\.TRIANGLES\s*,\s*0\s*,\s*3\s*\)/.test(html) && !/drawElements|gl\.TRIANGLE_STRIP|gl\.TRIANGLE_FAN/.test(html));
check('device pixel ratio is capped at 2', /Math\.min\([^)]*devicePixelRatio[^)]*,\s*2\s*\)/.test(html));

// The glow means something.
check('reads window.missionState every frame', /window\.missionState/.test(html) && /jobsRunning/.test(html) && /failedAt/.test(html));
check('keys 0 to 9 set the job count', /["']0["']/.test(html) && /["']9["']/.test(html));
check('the F key fires one failure', /['"]f['"]/i.test(html));
check('reduced motion holds one still frame', /prefers-reduced-motion/.test(html) && /reduce/.test(html));
check('without WebGL2 the carbon ground is CSS and one line of text', /repeating-linear-gradient/.test(html) && /getContext\(\s*['"]webgl2['"]/.test(html) && /fallback/i.test(html));
check('pauses when the tab is hidden', /visibilitychange/.test(html));

// Nothing that is not wanted.
check('no emoji', !/\p{Extended_Pictographic}/u.test(html));
check('no gradient text', !/background-clip\s*:\s*text/.test(html));
const hex = [...html.matchAll(/#([0-9a-f]{6})\b/gi)].map((m) => m[1]);
check('no purple colour is named', hex.every((h) => {
  const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  if (mx - mn < 30) return true;
  let hue;
  if (mx === r) hue = ((g - b) / (mx - mn) + (g < b ? 6 : 0)) * 60;
  else if (mx === g) hue = ((b - r) / (mx - mn) + 2) * 60;
  else hue = ((r - g) / (mx - mn) + 4) * 60;
  return hue < 250 || hue > 310;
}), hex.join(' '));
check('the page says what it is', /<title>[^<]+<\/title>/.test(html));

console.log(failures.length ? `\n${failures.length} failed: ${failures.join('; ')}` : '\nall pass');
process.exit(failures.length ? 1 : 0);
