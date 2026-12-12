import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../..');
const job = process.argv.includes('--job=hud') ? 'hud' : 'background';
const round = Number(
  process.argv.find((arg) => arg.startsWith('--round='))?.split('=')[1] || 1,
);
const laneRoot = path.join(root, 'stream-look', `${job}-fcc-b`);
const proof = path.join(laneRoot, 'proof');
const indexPath = path.join(laneRoot, 'index.html');

// This assertion intentionally runs before any browser work. It is the red test
// for a new offering: the implementation must exist before the gate can pass.
await assert.doesNotReject(
  fs.access(indexPath),
  `${job} index.html must exist`,
);
const source = await fs.readFile(indexPath, 'utf8');
assert(
  !/(?:src|href)=["'](?:https?:)?\/\//i.test(source),
  'No outside assets or requests',
);
assert(
  source.includes('window.missionState'),
  'The page reads window.missionState',
);
assert(
  source.includes('prefers-reduced-motion'),
  'Reduced motion is supported',
);
if (job === 'background') {
  assert(source.includes("getContext('webgl2'"), 'WebGL2 is required');
  assert(
    source.includes('gl.drawArrays(gl.TRIANGLES, 0, 3)'),
    'One full-screen triangle',
  );
  assert(
    source.includes('Math.min(window.devicePixelRatio || 1, 2)'),
    'Pixel ratio is capped at 2',
  );
  assert(
    /for\s*\(int i = 0; i < 6; \+\+i\)/.test(source),
    'The noise loop has six octaves',
  );
  assert(
    (source.match(/for\s*\(int i = 0; i < 6; \+\+i\)/g) || []).length === 1,
    'Only one noise loop',
  );
} else {
  assert(
    source.includes('../background-fcc-glm/index.html'),
    'HUD uses the chosen background from main',
  );
  assert(source.includes('Claudia'), 'Claudia avatar frame is present');
  assert(
    source.includes('window.missionState.jobs'),
    'Tracker reads missionState.jobs',
  );
  assert(source.includes('@media (max-width: 640px)'), 'Phone layout stacks');
}

await fs.mkdir(proof, { recursive: true });
const mime = new Map([
  ['.html', 'text/html; charset=utf-8'],
  ['.png', 'image/png'],
  ['.mjs', 'text/javascript; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
]);
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/favicon.ico') {
      res.writeHead(204);
      res.end();
      return;
    }
    const filename = path.resolve(root, `.${decodeURIComponent(url.pathname)}`);
    if (!filename.startsWith(`${root}${path.sep}`)) {
      res.writeHead(403);
      res.end();
      return;
    }
    const body = await fs.readFile(filename);
    res.writeHead(200, {
      'content-type':
        mime.get(path.extname(filename)) || 'application/octet-stream',
    });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end();
  }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({
  headless: true,
  args: ['--enable-unsafe-swiftshader'],
});
const externalRequests = [];
const pageUrl = `${origin}/stream-look/${job}-fcc-b/index.html`;

async function newPage(options = {}) {
  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: 1,
    ...options,
  });
  const page = await context.newPage();
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.origin !== origin && !['data:', 'blob:'].includes(url.protocol)) {
      externalRequests.push(request.url());
    }
  });
  return { context, page };
}

async function ready(page) {
  await page.goto(pageUrl, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__streamLookReady === true);
}

async function setJobs(page, count) {
  await page.evaluate((jobsRunning) => {
    window.missionState.jobsRunning = jobsRunning;
    window.missionState.failedAt = 0;
  }, count);
  await page.waitForTimeout(180);
}

const analysisPage = await browser.newPage();
await analysisPage.setContent('<!doctype html><title>Proof analysis</title>');

async function analyse(buffer) {
  return analysisPage.evaluate(async (base64) => {
    const image = new Image();
    image.src = `data:image/png;base64,${base64}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(image, 0, 0);
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let purple = 0;
    let luminance = 0;
    let red = 0;
    let green = 0;
    let blue = 0;
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i] / 255;
      const g = data[i + 1] / 255;
      const b = data[i + 2] / 255;
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const delta = max - min;
      let hue = 0;
      if (delta) {
        if (max === r) hue = 60 * (((g - b) / delta) % 6);
        else if (max === g) hue = 60 * ((b - r) / delta + 2);
        else hue = 60 * ((r - g) / delta + 4);
      }
      if (hue < 0) hue += 360;
      const saturation = max === 0 ? 0 : delta / max;
      if (hue >= 260 && hue <= 300 && saturation > 0.3) purple++;
      luminance += 0.2126 * r + 0.7152 * g + 0.0722 * b;
      red += r;
      green += g;
      blue += b;
    }
    const pixels = data.length / 4;
    return {
      width: canvas.width,
      height: canvas.height,
      purpleShare: (purple / pixels) * 100,
      meanLuminance: luminance / pixels,
      meanRgb: [red / pixels, green / pixels, blue / pixels],
    };
  }, buffer.toString('base64'));
}

async function compare(first, second) {
  return analysisPage.evaluate(
    async ([a64, b64]) => {
      async function pixels(base64) {
        const image = new Image();
        image.src = `data:image/png;base64,${base64}`;
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = image.width;
        canvas.height = image.height;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(image, 0, 0);
        return ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      }
      const a = await pixels(a64);
      const b = await pixels(b64);
      if (a.length !== b.length)
        throw new Error('Screenshot dimensions differ');
      let changed = 0;
      let changedOver2 = 0;
      for (let i = 0; i < a.length; i += 4) {
        const delta = Math.max(
          Math.abs(a[i] - b[i]),
          Math.abs(a[i + 1] - b[i + 1]),
          Math.abs(a[i + 2] - b[i + 2]),
        );
        if (delta > 0) changed++;
        if (delta > 2) changedOver2++;
      }
      const count = a.length / 4;
      return {
        changedPixelShare: (changed / count) * 100,
        changedOver2Share: (changedOver2 / count) * 100,
      };
    },
    [first.toString('base64'), second.toString('base64')],
  );
}

async function comparison(reference, offering, output, phone, label) {
  const dataUrl = await analysisPage.evaluate(
    async ({ reference64, offering64, phone: isPhone, label: text }) => {
      async function image(base64) {
        const result = new Image();
        result.src = `data:image/png;base64,${base64}`;
        await result.decode();
        return result;
      }
      const ref = await image(reference64);
      const mine = await image(offering64);
      const tileWidth = isPhone ? 390 : 960;
      const tileHeight = isPhone ? 844 : 540;
      const canvas = document.createElement('canvas');
      canvas.width = tileWidth * 2;
      canvas.height = tileHeight + 42;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#090d0b';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#f4f6f4';
      ctx.font = '600 16px system-ui, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.fillText("REFERENCE — JOSH'S CHOSEN LOOK", 16, 21);
      ctx.fillText(text, tileWidth + 16, 21);
      ctx.drawImage(ref, 0, 42, tileWidth, tileHeight);
      ctx.drawImage(mine, tileWidth, 42, tileWidth, tileHeight);
      ctx.strokeStyle = '#3a3f45';
      ctx.strokeRect(0.5, 42.5, canvas.width - 1, tileHeight - 1);
      return canvas.toDataURL('image/png');
    },
    {
      reference64: reference.toString('base64'),
      offering64: offering.toString('base64'),
      phone,
      label,
    },
  );
  await fs.writeFile(output, Buffer.from(dataUrl.split(',')[1], 'base64'));
}

async function contactSheet(desktop, phone, output) {
  const dataUrl = await analysisPage.evaluate(
    async ({ desktop64, phone64 }) => {
      async function image(base64) {
        const result = new Image();
        result.src = `data:image/png;base64,${base64}`;
        await result.decode();
        return result;
      }
      const labels = [
        '0 JOBS',
        '5 JOBS',
        '10 JOBS',
        'RED FLARE',
        'REDUCED MOTION',
      ];
      const canvas = document.createElement('canvas');
      canvas.width = 1920;
      canvas.height = 720;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#090d0b';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.font = '600 14px system-ui, sans-serif';
      ctx.textAlign = 'center';
      for (let i = 0; i < 5; i++) {
        const x = i * 384;
        ctx.fillStyle = '#f4f6f4';
        ctx.fillText(labels[i], x + 192, 20);
        ctx.drawImage(await image(desktop64[i]), x, 32, 384, 216);
        ctx.fillStyle = '#c9cfcc';
        ctx.fillText(labels[i], x + 192, 274);
        ctx.drawImage(await image(phone64[i]), x + 97, 286, 190, 411);
      }
      return canvas.toDataURL('image/png');
    },
    {
      desktop64: desktop.map((item) => item.toString('base64')),
      phone64: phone.map((item) => item.toString('base64')),
    },
  );
  await fs.writeFile(output, Buffer.from(dataUrl.split(',')[1], 'base64'));
}

const metrics = {
  job,
  round,
  generatedAt: new Date().toISOString(),
  renderer: 'Playwright Chromium, headless, --enable-unsafe-swiftshader',
  viewports: {},
  runtimeChecks: {},
};
if (job === 'hud') {
  function luminance(hex) {
    const channels = hex
      .match(/\w\w/g)
      .map((value) => parseInt(value, 16) / 255)
      .map((value) =>
        value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4,
      );
    return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
  }
  const panel = luminance('070b09');
  metrics.runtimeChecks.textContrast = Object.fromEntries(
    ['f4f6f4', 'c9cfcc', 'a8b0ab', '6ce99a', 'ff7a70'].map((colour) => {
      const ratio = (luminance(colour) + 0.05) / (panel + 0.05);
      assert(
        ratio >= 7,
        `#${colour} must have at least 7:1 contrast on the panel base`,
      );
      return [`#${colour}`, ratio];
    }),
  );
}
const desktopProofs = [];
const phoneProofs = [];

try {
  for (const viewport of [
    { name: 'desktop', width: 1920, height: 1080 },
    { name: 'phone', width: 390, height: 844 },
  ]) {
    const { context, page } = await newPage({
      viewport: { width: viewport.width, height: viewport.height },
    });
    await ready(page);
    const states = [];
    const stateMetrics = {};
    let restFirst;
    for (const count of [0, 5, 10]) {
      await setJobs(page, count);
      const buffer = await page.screenshot({ type: 'png' });
      await fs.writeFile(
        path.join(proof, `${viewport.name}-jobs-${count}.png`),
        buffer,
      );
      stateMetrics[`jobs${count}`] = await analyse(buffer);
      states.push(buffer);
      if (count === 0) restFirst = buffer;
    }
    await page.waitForTimeout(500);
    const restSecond = await page.screenshot({ type: 'png' });
    const alive = await compare(restFirst, restSecond);

    await setJobs(page, 5);
    await page.keyboard.press('f');
    // Catch the travelling flare inside both the wide and narrow viewports.
    await page.waitForTimeout(1250);
    const flare = await page.screenshot({ type: 'png' });
    await fs.writeFile(
      path.join(proof, `${viewport.name}-red-flare.png`),
      flare,
    );
    stateMetrics.redFlare = await analyse(flare);
    states.push(flare);

    const reducedContext = await browser.newContext({
      viewport: { width: viewport.width, height: viewport.height },
      deviceScaleFactor: 1,
      reducedMotion: 'reduce',
    });
    const reducedPage = await reducedContext.newPage();
    await ready(reducedPage);
    await setJobs(reducedPage, 0);
    const reduced = await reducedPage.screenshot({ type: 'png' });
    await fs.writeFile(
      path.join(proof, `${viewport.name}-reduced-motion.png`),
      reduced,
    );
    await reducedPage.waitForTimeout(500);
    const reducedSecond = await reducedPage.screenshot({ type: 'png' });
    const still = await compare(reduced, reducedSecond);
    stateMetrics.reducedMotion = await analyse(reduced);
    states.push(reduced);
    await reducedContext.close();

    if (job === 'hud') {
      assert.equal(
        await page.locator('.job-row').count(),
        5,
        'Five sample jobs render',
      );
      assert(
        await page
          .locator('iframe')
          .evaluate(
            (frame) => !!frame.contentDocument?.querySelector('canvas'),
          ),
        'Chosen main background is live',
      );
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      );
      assert(!overflow, `${viewport.name} has no horizontal overflow`);
      if (viewport.name === 'phone') {
        const avatar = await page.locator('.avatar-panel').boundingBox();
        const map = await page.locator('.map-panel').boundingBox();
        const tracker = await page.locator('.tracker-panel').boundingBox();
        const hotbar = await page.locator('.hotbar').boundingBox();
        assert(map.y > avatar.y && tracker.y > map.y, 'Phone panels stack');
        assert(
          hotbar.x >= 0 && hotbar.x + hotbar.width <= viewport.width,
          'Phone hotbar fits the viewport',
        );
      }
    }

    assert(
      alive.changedPixelShare >= 2,
      `${viewport.name} rest motion must change at least 2% of pixels`,
    );
    assert.equal(
      still.changedPixelShare,
      0,
      `${viewport.name} reduced motion must be still`,
    );
    for (const [state, values] of Object.entries(stateMetrics)) {
      assert(
        values.purpleShare < 0.5,
        `${viewport.name} ${state} purple share must be below 0.5%`,
      );
    }
    metrics.viewports[viewport.name] = {
      aliveAtRest: alive,
      reducedMotion: still,
      states: stateMetrics,
    };
    if (viewport.name === 'desktop') desktopProofs.push(...states);
    else phoneProofs.push(...states);
    await context.close();
  }

  if (job === 'background') {
    const { context, page } = await newPage({
      viewport: { width: 800, height: 600 },
      deviceScaleFactor: 3,
    });
    await ready(page);
    const ratio = await page.evaluate(() => {
      const canvas = document.querySelector('canvas');
      return {
        width: canvas.width,
        height: canvas.height,
        expectedWidth: innerWidth * 2,
        expectedHeight: innerHeight * 2,
      };
    });
    assert(
      ratio.width <= ratio.expectedWidth &&
        ratio.height <= ratio.expectedHeight,
      'Pixel ratio cap works at DPR 3',
    );
    await page.keyboard.press('9');
    assert.equal(
      await page.evaluate(() => window.missionState.jobsRunning),
      9,
      'Number keys set job count',
    );
    await page.keyboard.press('f');
    assert(
      await page.evaluate(() => window.missionState.failedAt > 0),
      'F fires a failure',
    );
    metrics.runtimeChecks.pixelRatioAtDpr3 = ratio;
    await context.close();

    const fallback = await newPage();
    await fallback.page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        return type === 'webgl2' ? null : original.call(this, type, ...args);
      };
    });
    await fallback.page.goto(pageUrl);
    await fallback.page.waitForSelector('#fallback', { state: 'visible' });
    const fallbackText = (
      await fallback.page.locator('#fallback').innerText()
    ).trim();
    assert.equal(
      fallbackText.split('\n').filter(Boolean).length,
      1,
      'Fallback has one line of text',
    );
    await fallback.page.screenshot({
      path: path.join(proof, 'desktop-no-webgl2.png'),
    });
    metrics.runtimeChecks.noWebgl2Fallback = fallbackText;
    await fallback.context.close();
  }

  assert.deepEqual(externalRequests, [], 'No outside requests occurred');
  const desktopReference = await fs.readFile(
    path.join(root, 'stream-look/reference/fleet-map-desktop.png'),
  );
  const phoneReference = await fs.readFile(
    path.join(root, 'stream-look/reference/fleet-map-phone.png'),
  );
  await comparison(
    desktopReference,
    desktopProofs[1],
    path.join(proof, 'comparison-desktop.png'),
    false,
    `FCC-B — ${job.toUpperCase()} — ROUND ${round}`,
  );
  await comparison(
    phoneReference,
    phoneProofs[1],
    path.join(proof, 'comparison-phone.png'),
    true,
    `FCC-B — ${job.toUpperCase()} — ROUND ${round}`,
  );
  await contactSheet(
    desktopProofs,
    phoneProofs,
    path.join(proof, 'contact-sheet.png'),
  );
  metrics.reference = {
    desktop: await analyse(desktopReference),
    phone: await analyse(phoneReference),
  };
  metrics.runtimeChecks.externalRequests = externalRequests;
  metrics.result = 'PASS';
} catch (error) {
  metrics.result = 'FAIL';
  metrics.error = error.stack;
  throw error;
} finally {
  await fs.writeFile(
    path.join(proof, 'metrics.json'),
    `${JSON.stringify(metrics, null, 2)}\n`,
  );
  const rows = Object.entries(metrics.viewports).flatMap(
    ([viewport, values]) => [
      `| ${viewport} | rest changed pixels | ${values.aliveAtRest.changedPixelShare.toFixed(3)}% | >= 2% |`,
      `| ${viewport} | rest changed pixels (>2/255) | ${values.aliveAtRest.changedOver2Share.toFixed(3)}% | reported |`,
      `| ${viewport} | reduced-motion changed pixels | ${values.reducedMotion.changedPixelShare.toFixed(3)}% | 0% |`,
      ...Object.entries(values.states).map(
        ([state, values2]) =>
          `| ${viewport} ${state} | purple pixels | ${values2.purpleShare.toFixed(5)}% | < 0.5% |`,
      ),
    ],
  );
  const report = `# Eyes gate: ${job}-fcc-b\n\nResult: **${metrics.result}**. Renderer: ${metrics.renderer}. Round: ${round}.\n\n| Viewport/state | Measure | Result | Gate |\n| --- | --- | ---: | ---: |\n${rows.join('\n')}\n\nComparison sheets place this offering beside Josh's reference at desktop and phone widths. This runtime cannot ingest images, so the numerical and structural gates are checked here and the final visual judgment is left to the head chef.\n`;
  await fs.writeFile(path.join(proof, 'report.md'), report);
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}

console.log(JSON.stringify(metrics, null, 2));
