// The helper's whole surface. Mounted inside the page's own local server, so no
// extra port is opened. Routes map one to one onto the core's fixed actions.

import { refusal } from "./guard.js";

export const PREFIX = "/api/window-cards";
const MAX_BODY = 4096;

function send(res, status, body) {
  const text = JSON.stringify(body);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
  });
  res.end(text);
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) return reject(new Error("too-big")); // keep draining, keep nothing
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        const value = chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : {};
        resolve(value && typeof value === "object" ? value : {});
      } catch {
        reject(new Error("bad-json"));
      }
    });
    req.on("error", reject);
  });
}

const windowId = (value) => (Number.isSafeInteger(value) && value > 0 ? value : null);
const shortText = (value, max) => (typeof value === "string" && value.length > 0 && value.length <= max ? value : null);

/**
 * @param {ReturnType<import("./core.js").createCore>} core
 * @returns {(req, res, next?: () => void) => Promise<void>}
 */
export function createHandler(core) {
  return async function windowCards(req, res, next) {
    const url = new URL(req.url ?? "/", "http://local");
    if (url.pathname !== PREFIX && !url.pathname.startsWith(PREFIX + "/")) {
      if (next) return next();
      return send(res, 404, { error: "not-found" });
    }
    const why = refusal(req);
    if (why) return send(res, 403, { error: why });
    const route = `${req.method} ${url.pathname.slice(PREFIX.length) || "/"}`;

    try {
      if (route === "GET /state") {
        const self = url.searchParams.get("self");
        return send(res, 200, await core.getState(self && self.length <= 120 ? self : undefined));
      }

      if (route === "GET /thumb" || route === "GET /icon") {
        const id = windowId(Number(url.searchParams.get("id")));
        const width = Math.min(960, Math.max(160, Number(url.searchParams.get("w")) || 640));
        const picture = id ? await core.picture(route === "GET /icon" ? "icon" : "thumb", id, width) : null;
        if (!picture) return send(res, 404, { error: "no-picture" });
        res.writeHead(200, {
          "content-type": picture.type,
          "cache-control": "no-store",
          "x-content-type-options": "nosniff",
        });
        return res.end(picture.data);
      }

      if (req.method !== "POST") return send(res, 404, { error: "not-found" });
      const body = await readJson(req);

      if (route === "POST /switch") {
        const id = windowId(body.id);
        return id ? send(res, 200, await core.switchTo(id)) : send(res, 400, { error: "bad-id" });
      }
      if (route === "POST /pull-up" || route === "POST /open") {
        const appId = shortText(body.appId, 40);
        if (!appId) return send(res, 400, { error: "bad-app" });
        return send(res, 200, await (route === "POST /open" ? core.open(appId) : core.pullUp(appId)));
      }
      if (route === "POST /close") {
        const id = windowId(body.id);
        return id ? send(res, 200, await core.requestClose(id)) : send(res, 400, { error: "bad-id" });
      }
      if (route === "POST /confirm" || route === "POST /cancel") {
        const askId = shortText(body.askId, 40);
        if (!askId) return send(res, 400, { error: "bad-ask" });
        return send(res, 200, route === "POST /confirm" ? await core.confirm(askId) : core.cancel(askId));
      }
      if (route === "POST /say") {
        const text = shortText(body.text, 200);
        return text ? send(res, 200, await core.say(text, { source: "typed" })) : send(res, 400, { error: "bad-text" });
      }
      if (route === "POST /mic") return send(res, 200, await core.setMic(body.on === true));
      return send(res, 404, { error: "not-found" });
    } catch (error) {
      const code = error?.message === "too-big" || error?.message === "bad-json" ? 400 : 500;
      return send(res, code, { error: code === 400 ? error.message : "helper-trouble", message: String(error?.message ?? error).slice(0, 200) });
    }
  };
}
