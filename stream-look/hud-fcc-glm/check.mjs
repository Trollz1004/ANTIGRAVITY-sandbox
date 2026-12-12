// Test for the rules the stream look brief puts on the HUD.
// Run from anywhere: node check.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const file = path.join(here, 'index.html');
const background = path.join(here, '..', 'background-fcc-glm', 'index.html');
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

// Nothing from outside.
const srcs = [...html.matchAll(/\b(?:src|href)\s*=\s*["']([^"']+)["']/gi)].map((m) => m[1]);
check('no outside src or href', srcs.every((s) => !/https?:/i.test(s) && !/^\/\//.test(s)), srcs.join(' '));
check('no link, import or fetch to the web', !/<link\b|@import|url\(\s*["']?https?:|fetch\(|XMLHttpRequest|new\s+Worker/i.test(html));
check('no font is requested', !/fonts\.googleapis|@font-face/i.test(html));

// The four parts.
for (const id of ['avatar-frame', 'hotbar', 'tracker', 'pcs']) {
  check(`part ${id} exists once`, (html.match(new RegExp(`id="${id}"`, 'g')) || []).length === 1);
}
const css = html.slice(0, html.indexOf('</style>'));
const rule = (sel) => (css.split('}').find((b) => b.split('{')[0].trim() === sel) || '');
check('the avatar frame sits top left', /top:\s*16px/.test(rule('#avatar-frame')) && /left:\s*16px/.test(rule('#avatar-frame')));
check('the map sits top right', /right:\s*16px/.test(rule('#right')));
check('the hotbar sits bottom centre', /bottom:\s*16px/.test(rule('#hotbar')) && /translateX\(-50%\)/.test(rule('#hotbar')));
const hotbar = html.slice(html.indexOf('id="hotbar"'), html.indexOf('</nav>', html.indexOf('id="hotbar"')));
const buttons = hotbar.match(/<button\b[\s\S]*?<\/button>/g) || [];
check('every hotbar slot is a real button with a name', buttons.length >= 4 && buttons.every((b) => /aria-label="[^"]+"/.test(b)), String(buttons.length));
check('hotbar hit areas are 44px or larger', /min-height:\s*(\d+)px/.test(rule('.slot')) && Number(rule('.slot').match(/min-height:\s*(\d+)px/)[1]) >= 44 && /width:\s*(\d+)px/.test(rule('.slot')) && Number(rule('.slot').match(/width:\s*(\d+)px/)[1]) >= 44);

// The job tracker.
check('the tracker reads window.missionState.jobs', /window\.missionState/.test(html) && /\.jobs\b/.test(html));
const sample = html.slice(html.indexOf('const SAMPLE'), html.indexOf('];', html.indexOf('const SAMPLE')));
check('five sample jobs are in the proof', (sample.match(/name:\s*["']/g) || []).length === 5, String((sample.match(/name:\s*["']/g) || []).length));

// Phone width stacks the parts.
const phone = css.slice(css.indexOf('@media (max-width'));
check('at phone width it stacks', /@media \(max-width:\s*\d+px\)/.test(css) && /flex-direction:\s*column/.test(phone) && /position:\s*static/.test(phone));

// The background under the HUD is this lane's own background, the same text.
const stage = (html.match(/<script id="stage-code">([\s\S]*?)<\/script>/) || [])[1] || '';
const own = (fs.existsSync(background) ? fs.readFileSync(background, 'utf8').match(/<script>([\s\S]*?)<\/script>/) : [])[1] || '';
check('the stage script is the same text as background-fcc-glm', stage.length > 100 && own.length > 100 && stage.trim() === own.trim(), `hud ${stage.length} chars, background ${own.length} chars`);
const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
const twice = ids.filter((id, i) => ids.indexOf(id) !== i);
check('every id is used once', twice.length === 0, twice.join(', '));

// Text keeps 7 to 1 on the darkest glass over the brightest streak.
const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
const Y = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const g = /\.glass\s*\{[^}]*rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([\d.]+)\s*\)/.exec(css);
const glass = g ? [Number(g[1]), Number(g[2]), Number(g[3]), Number(g[4])] : [];
const streak = [143, 245, 178];
const worst = glass.length === 4 ? streak.map((c, i) => glass[3] * glass[i] + (1 - glass[3]) * c) : [255, 255, 255];
const textColours = [...new Set([...css.matchAll(/(?:^|[;{])\s*color:\s*#([0-9a-f]{6})/gi)].map((m) => m[1]))];
const contrasts = textColours.map((hx) => {
  const c = [0, 2, 4].map((i) => parseInt(hx.slice(i, i + 2), 16));
  return { hx, ratio: +((Y(c) + 0.05) / (Y(worst) + 0.05)).toFixed(1) };
});
check('every text colour is 7 to 1 on the glass', contrasts.length > 0 && contrasts.every((c) => c.ratio >= 7), contrasts.map((c) => `#${c.hex || c.hx} ${c.ratio}`).join(', '));

// The green glow goes only on what can be acted on.
const glowing = css.split('}').filter((b) => /box-shadow:\s*(?!none)/.test(b) && /rgba\(\s*94\s*,\s*227/.test(b));
check('the green glow is on the .lit rule only', glowing.length >= 1 && glowing.every((b) => /\.lit/.test(b.split('{')[0])), glowing.map((b) => b.split('{')[0].trim()).join(' | '));
check('the lit class follows a job that needs you', /needs you/.test(html) && /classList\.toggle\("lit"/.test(html));

// Nothing that is not wanted.
check('no emoji', !/\p{Extended_Pictographic}/u.test(html));
check('no gradient text', !/background-clip\s*:\s*text/.test(html));
check('no animation in the HUD', !/@keyframes|\btransition\s*:|\banimation\s*:/.test(css));
check('the page says what it is', /<title>[^<]+<\/title>/.test(html));

console.log(failures.length ? `\n${failures.length} failed: ${failures.join('; ')}` : '\nall pass');
process.exit(failures.length ? 1 : 0);
