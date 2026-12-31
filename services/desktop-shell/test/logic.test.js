import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  WINDOW,
  windowOptions,
  clampToWorkArea,
  defaultPosition,
  parseSaved,
  hit,
  signFor,
  cleanRects,
  pageHealth,
  helperBase,
  resolveAsset,
} from "../src/logic.js";

import { blinkAmount, lookAngles, nextBlinkDelay } from "../src/renderer/motion.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const area = { x: 0, y: 0, width: 1280, height: 680 };

test("the window can never take the keyboard and always stays on top", () => {
  const o = windowOptions({ x: 10, y: 20 }, "/p.cjs");
  assert.equal(o.focusable, false);
  assert.equal(o.show, false, "shown later without becoming the active window");
  assert.equal(o.alwaysOnTop, true);
  assert.equal(o.frame, false);
  assert.equal(o.transparent, true);
  assert.equal(o.skipTaskbar, true);
  assert.equal(o.resizable, false);
  assert.equal(o.hasShadow, false);
  assert.deepEqual([o.x, o.y, o.width, o.height], [10, 20, WINDOW.width, WINDOW.height]);
});

test("the page inside the window is locked down", () => {
  const w = windowOptions({ x: 0, y: 0 }, "/p.cjs").webPreferences;
  assert.equal(w.contextIsolation, true);
  assert.equal(w.nodeIntegration, false);
  assert.equal(w.sandbox, true);
  assert.equal(w.preload, "/p.cjs");
});

test("it starts low on the right and is pulled back when dragged off screen", () => {
  const start = defaultPosition(area);
  assert.equal(start.x + WINDOW.width, area.width - 24);
  assert.equal(start.y + WINDOW.height, area.height - 24);
  assert.deepEqual(clampToWorkArea({ x: -900, y: -50 }, [area]), { x: 0, y: 0 });
  assert.deepEqual(clampToWorkArea({ x: 5000, y: 5000 }, [area]), { x: 1280 - WINDOW.width, y: 680 - WINDOW.height });
  assert.deepEqual(clampToWorkArea({ x: 300, y: 60 }, [area]), { x: 300, y: 60 });
});

test("with two screens it stays on the one it is nearest to", () => {
  const second = { x: 1280, y: 0, width: 1920, height: 1040 };
  assert.deepEqual(clampToWorkArea({ x: 2000, y: 200 }, [area, second]), { x: 2000, y: 200 });
  assert.equal(clampToWorkArea({ x: 4000, y: 200 }, [area, second]).x, 1280 + 1920 - WINDOW.width);
});

test("a damaged saved place is ignored", () => {
  assert.equal(parseSaved("{oops"), null);
  assert.equal(parseSaved('{"x":"1","y":2}'), null);
  assert.equal(parseSaved('{"x":1e999,"y":2}'), null);
  assert.deepEqual(parseSaved('{"x":12.7,"y":-3,"extra":1}'), { x: 13, y: -3 });
});

test("clicks pass through everywhere except the figure and the buttons", () => {
  const rects = [{ x: 100, y: 50, width: 120, height: 300 }, { x: 20, y: 480, width: 300, height: 64 }];
  assert.equal(hit({ x: 150, y: 100 }, rects), true);
  assert.equal(hit({ x: 30, y: 500 }, rects), true);
  assert.equal(hit({ x: 10, y: 10 }, rects), false);
  assert.equal(hit({ x: 150, y: 100 }, []), false);
  assert.equal(hit({ x: 150, y: 100 }, [{ x: 0, y: 0, width: NaN, height: 5 }]), false);
});

test("the head turns toward the mouse but never past a natural angle", () => {
  const ahead = lookAngles(0, 0);
  assert.deepEqual(ahead, { yaw: 0, pitch: 0 });
  const right = lookAngles(400, 0);
  assert.ok(right.yaw > 0.2 && right.yaw <= 0.7);
  const far = lookAngles(-90000, 90000);
  assert.equal(far.yaw, -0.7);
  assert.equal(far.pitch, 0.4);
  assert.deepEqual(lookAngles(NaN, 3), { yaw: 0, pitch: 0 });
});

test("blinks come every few seconds and last a moment", () => {
  assert.equal(nextBlinkDelay(0), 2200);
  assert.equal(nextBlinkDelay(1), 6200);
  assert.equal(blinkAmount(-1), 0);
  assert.equal(blinkAmount(0), 0);
  assert.equal(blinkAmount(80), 1);
  assert.ok(blinkAmount(40) > 0 && blinkAmount(40) < 1);
  assert.equal(blinkAmount(160), 0);
  assert.equal(blinkAmount(999), 0);
});

test("the sign says OFF AIR only when the helper itself says the microphone is off", () => {
  assert.equal(signFor(null).key, "unknown");
  assert.equal(signFor(undefined).key, "unknown");
  assert.equal(signFor({}).key, "unknown");
  assert.equal(signFor({ mic: { on: "no" } }).key, "unknown");
  assert.equal(signFor({ mic: { on: true, unsure: false, changing: false } }).key, "on");
  assert.equal(signFor({ mic: { on: false, unsure: false, changing: true } }).key, "wait");
  assert.equal(signFor({ mic: { on: true, unsure: false, changing: true } }).key, "wait");
  assert.equal(signFor({ mic: { on: false, unsure: true, changing: false } }).key, "unknown");
  const off = signFor({ mic: { on: false, unsure: false, changing: false } });
  assert.equal(off.key, "off");
  assert.equal(off.word, "OFF AIR");
  for (const state of [null, {}, { mic: { on: true } }, { mic: { on: false, unsure: true } }, { mic: { on: false, changing: true } }]) {
    assert.notEqual(signFor(state).word, "OFF AIR");
  }
});

test("on a screen shorter than the window the sign and Close stay on it", () => {
  const short = { x: 0, y: 0, width: 854, height: 440 };
  const at = clampToWorkArea({ x: 100, y: 0 }, [short]);
  assert.equal(at.y + WINDOW.height, 440);
  assert.equal(clampToWorkArea({ x: 100, y: -900 }, [short]).y + WINDOW.height, 440);
});

test("the page may report a few click areas and no more", () => {
  assert.deepEqual(cleanRects("x"), []);
  assert.equal(cleanRects(new Array(50).fill({ x: 1, y: 1, width: 1, height: 1 })).length, 8);
  assert.ok(Number.isNaN(cleanRects([null])[0].x));
});

test("a page that stops saying it is alive is not trusted with the sign", () => {
  assert.equal(pageHealth(0), "alive");
  assert.equal(pageHealth(2900), "alive");
  assert.equal(pageHealth(3100), "quiet");
  assert.equal(pageHealth(12100), "lost");
  assert.equal(pageHealth(NaN), "lost");
});

test("the mic helper is only ever reached on this PC", () => {
  assert.equal(helperBase({}), "http://127.0.0.1:3000");
  assert.equal(helperBase({ MISSION_OS_PAGE_URL: "http://localhost:3111/" }), "http://localhost:3111");
  assert.equal(helperBase({ MISSION_OS_PAGE_URL: "http://example.com:3000" }), "http://127.0.0.1:3000");
  assert.equal(helperBase({ MISSION_OS_PAGE_URL: "https://127.0.0.1.evil.test" }), "http://127.0.0.1:3000");
  assert.equal(helperBase({ MISSION_OS_PAGE_URL: "file:///c:/x" }), "http://127.0.0.1:3000");
});

test("the window can load its own files and the figure, and nothing else", () => {
  const roots = { app: "/a/renderer", three: "/n/three", vrm: "/n/vrm", avatar: "/f/figure.glb" };
  assert.equal(resolveAsset("/app/index.html", roots), path.resolve("/a/renderer/index.html"));
  assert.equal(resolveAsset("/vendor/three/build/three.module.js", roots), path.resolve("/n/three/build/three.module.js"));
  assert.equal(resolveAsset("/vendor/three-vrm/three-vrm.module.min.js", roots), path.resolve("/n/vrm/three-vrm.module.min.js"));
  assert.equal(resolveAsset("/avatar/model", roots), "/f/figure.glb");
  assert.equal(resolveAsset("/app/../../etc/passwd", roots), null);
  assert.equal(resolveAsset("/app/%2e%2e/%2e%2e/secret", roots), null);
  assert.equal(resolveAsset("/app/..%5c..%5csecret", roots), null);
  assert.equal(resolveAsset("/vendor/three/../../x", roots), null);
  assert.equal(resolveAsset("/avatar/other", roots), null);
  assert.equal(resolveAsset("/elsewhere/x", roots), null);
  assert.equal(resolveAsset("/app/a\0b", roots), null);
});

test("the page's one inline block is the import list its security rule names", () => {
  const html = readFileSync(path.join(here, "../src/renderer/index.html"), "utf8");
  const map = /<script type="importmap">([\s\S]*?)<\/script>/.exec(html);
  assert.ok(map, "import list present");
  const hash = createHash("sha256").update(map[1]).digest("base64");
  assert.ok(html.includes(`'sha256-${hash}'`), "the rule carries this block's own hash");
  assert.ok(!/unsafe-inline|unsafe-eval/.test(html));
  assert.equal((html.match(/<script/g) ?? []).length, 3);
  assert.ok(html.indexOf("/app/sign.js") < html.indexOf("/app/avatar.js"), "the sign is wired before the figure");
});
