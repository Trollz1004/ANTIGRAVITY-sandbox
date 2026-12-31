import assert from "node:assert/strict";
import http from "node:http";
import { after, before, test } from "node:test";
import { checkApps, DEFAULT_APPS } from "../src/apps.js";
import { createCore } from "../src/core.js";
import { createDemoBridge } from "../src/demo-bridge.js";
import { refusal } from "../src/guard.js";
import { createHandler, PREFIX } from "../src/handler.js";

let server;
let port;
const { apps } = checkApps(DEFAULT_APPS);

before(async () => {
  const core = createCore({ bridge: createDemoBridge(), apps, demo: true, sleep: async () => {} });
  server = http.createServer(createHandler(core));
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  port = server.address().port;
});
after(() => server.close());

/** Raw request, so the test can send headers a browser would not let a page set. */
function call(method, path, { headers = {}, body, host } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { host: "127.0.0.1", port, method, path: PREFIX + path, headers: { host: host ?? `127.0.0.1:${port}`, ...headers } },
      (res) => {
        const chunks = [];
        res.on("data", (chunk) => chunks.push(chunk));
        res.on("end", () => {
          const raw = Buffer.concat(chunks);
          let json = null;
          try {
            json = JSON.parse(raw.toString("utf8"));
          } catch {}
          resolve({ status: res.statusCode, json, raw, type: res.headers["content-type"], cors: res.headers["access-control-allow-origin"] });
        });
      },
    );
    req.on("error", reject);
    if (body !== undefined) req.write(typeof body === "string" ? body : JSON.stringify(body));
    req.end();
  });
}

const page = { "x-mission-os": "window-cards" };
const post = { ...page, "content-type": "application/json" };

test("the page on this PC can read the state", async () => {
  const reply = await call("GET", "/state", { headers: page });
  assert.equal(reply.status, 200);
  assert.equal(reply.json.windows.length, 5);
  assert.equal(reply.cors, undefined, "no other site is ever invited in");
});

test("a request without the page header is refused", async () => {
  assert.equal((await call("GET", "/state")).json.error, "no-page-header");
  assert.equal((await call("POST", "/switch", { headers: { "content-type": "application/json" }, body: { id: 1001 } })).status, 403);
});

test("a page from another site is refused, even with the header", async () => {
  const evil = { ...post, origin: "https://evil.example" };
  assert.equal((await call("POST", "/switch", { headers: evil, body: { id: 1001 } })).json.error, "other-site");
  const cross = { ...post, "sec-fetch-site": "cross-site" };
  assert.equal((await call("POST", "/switch", { headers: cross, body: { id: 1001 } })).json.error, "other-site");
  const otherPort = { ...post, origin: "http://127.0.0.1:1" };
  assert.equal((await call("POST", "/switch", { headers: otherPort, body: { id: 1001 } })).json.error, "other-site");
});

test("a web address that points back at this PC is refused", async () => {
  assert.equal((await call("GET", "/state", { headers: page, host: "evil.example" })).json.error, "bad-host");
  assert.equal((await call("GET", "/state", { headers: page, host: "127.0.0.1.evil.example:80" })).json.error, "bad-host");
});

test("another computer is refused", () => {
  const req = { socket: { remoteAddress: "192.0.2.7" }, headers: { host: "localhost:3000", ...page }, method: "GET" };
  assert.equal(refusal(req), "not-this-pc");
  req.socket.remoteAddress = "::1";
  assert.equal(refusal(req), null);
});

test("the same page, same origin, may act", async () => {
  const same = { ...post, origin: `http://127.0.0.1:${port}`, "sec-fetch-site": "same-origin" };
  const reply = await call("POST", "/switch", { headers: same, body: { id: 1002 } });
  assert.equal(reply.status, 200);
  assert.equal(reply.json.ok, true);
});

test("a form post is refused because it is not JSON", async () => {
  const form = { ...page, "content-type": "text/plain" };
  assert.equal((await call("POST", "/switch", { headers: form, body: '{"id":1001}' })).json.error, "bad-body-type");
});

test("bad input is refused before anything happens", async () => {
  assert.equal((await call("POST", "/switch", { headers: post, body: { id: "1001; calc" } })).status, 400);
  assert.equal((await call("POST", "/open", { headers: post, body: { appId: { file: "cmd.exe" } } })).status, 400);
  assert.equal((await call("POST", "/open", { headers: post, body: { appId: "cmd" } })).json.ok, false);
  assert.equal((await call("POST", "/say", { headers: post, body: { text: "x".repeat(300) } })).status, 400);
  assert.equal((await call("POST", "/say", { headers: post, body: "{" })).status, 400);
  assert.equal((await call("POST", "/say", { headers: post, body: { text: "y".repeat(5000) } })).status, 400);
  assert.equal((await call("POST", "/run", { headers: post, body: { command: "calc" } })).status, 404);
  assert.equal((await call("PUT", "/state", { headers: page })).json.error, "bad-method");
});

test("closing takes two steps over the wire", async () => {
  const asked = await call("POST", "/close", { headers: post, body: { id: 1003 } });
  assert.equal(asked.json.asks, true);
  let state = (await call("GET", "/state", { headers: page })).json;
  assert.ok(state.windows.some((win) => win.id === 1003));
  const done = await call("POST", "/confirm", { headers: post, body: { askId: asked.json.askId } });
  assert.equal(done.json.ok, true);
  state = (await call("GET", "/state", { headers: page })).json;
  assert.ok(!state.windows.some((win) => win.id === 1003));
});

test("pictures come only for listed windows", async () => {
  const thumb = await call("GET", "/thumb?id=1001&w=640", { headers: page });
  assert.equal(thumb.status, 200);
  assert.equal(thumb.type, "image/svg+xml");
  assert.equal((await call("GET", "/thumb?id=999999", { headers: page })).status, 404);
  assert.equal((await call("GET", "/thumb?id=1001")).status, 403);
});

test("a request that came through a forwarder or tunnel is refused", () => {
  for (const name of ["x-forwarded-for", "x-forwarded-host", "forwarded", "via", "x-real-ip"]) {
    const req = { socket: { remoteAddress: "127.0.0.1" }, headers: { host: "localhost:3000", ...page, [name]: "203.0.113.9" }, method: "GET" };
    assert.equal(refusal(req), "forwarded", name);
  }
});
