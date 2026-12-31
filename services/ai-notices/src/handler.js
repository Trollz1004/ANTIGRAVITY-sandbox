// Two routes: read the notices, answer one. The same guard as the window cards
// decides who may ask: only this page, on this PC.

import { refusal } from "../../window-cards/src/guard.js";
import { SITES } from "./sites.js";

export const PREFIX = "/api/ai-notices";
const MAX_BODY = 8192;

function send(res, status, body) {
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
  });
  res.end(JSON.stringify(body));
}

async function readJson(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size <= MAX_BODY) chunks.push(chunk); // keep draining, keep nothing more
  }
  if (size > MAX_BODY) return null;
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    return value && typeof value === "object" ? value : null;
  } catch {
    return null;
  }
}

/** openStore runs on the first allowed request, so a refused one touches no file. */
export function createHandler({ openStore, demo = false }) {
  let store = null;
  return async function aiNotices(req, res, next) {
    // This sees every request to the page server, so look before reading: some paths can't be read.
    if (!req.url?.startsWith(PREFIX)) return next ? next() : send(res, 404, { error: "not-found" });
    const { pathname } = new URL(req.url, "http://local");
    if (pathname !== PREFIX && !pathname.startsWith(`${PREFIX}/`)) return next ? next() : send(res, 404, { error: "not-found" });
    const why = refusal(req);
    if (why) return send(res, 403, { error: why });
    try {
      store ??= openStore();
      const route = `${req.method} ${pathname.slice(PREFIX.length)}`;
      if (route === "GET /state") return send(res, 200, { demo, notices: store.list(), sites: SITES });
      if (route === "POST /decide") {
        const body = await readJson(req);
        if (!body || ["ref", "rev", "action"].some((key) => typeof body[key] !== "string")) return send(res, 400, { error: "bad-body" });
        return send(res, 200, store.decide(body));
      }
      return send(res, 404, { error: "not-found" });
    } catch {
      return send(res, 500, { error: "helper-trouble" });
    }
  };
}
