// Who may talk to the helper: only a page served from this PC, to this PC.
// Each check has a reason, because this helper can move and close windows.

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
const LOCAL_ADDRESSES = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);
const FORWARDED = ["x-forwarded-for", "x-forwarded-host", "x-forwarded-proto", "forwarded", "via", "x-real-ip"];
export const PAGE_HEADER = "x-mission-os";
export const PAGE_HEADER_VALUE = "window-cards";

function hostName(host) {
  const text = String(host ?? "").toLowerCase();
  if (text.startsWith("[")) return text.slice(0, text.indexOf("]") + 1);
  return text.split(":")[0];
}

/**
 * @returns {null|string} null when allowed, else a short reason.
 */
export function refusal(req) {
  // 1. Another computer on the network never gets in.
  if (!LOCAL_ADDRESSES.has(req.socket?.remoteAddress ?? "")) return "not-this-pc";
  // A tunnel or forwarder on this PC would make a far-away visitor look local.
  for (const name of FORWARDED) if (req.headers[name] !== undefined) return "forwarded";
  // 2. A web address that secretly points at this PC (DNS rebinding) is refused.
  const host = String(req.headers.host ?? "").toLowerCase();
  if (!LOCAL_HOSTS.has(hostName(host))) return "bad-host";
  // 3. A page from any other site is refused, also when the browser hides the reply.
  const origin = req.headers.origin;
  if (origin !== undefined) {
    let originHost;
    try {
      originHost = new URL(origin).host.toLowerCase();
    } catch {
      return "bad-origin";
    }
    if (originHost !== host) return "other-site";
  }
  const site = req.headers["sec-fetch-site"];
  if (site !== undefined && site !== "same-origin") return "other-site";
  // 4. A plain link, picture tag or form cannot set this header, so they are refused.
  if (req.headers[PAGE_HEADER] !== PAGE_HEADER_VALUE) return "no-page-header";
  if (req.method !== "GET" && req.method !== "POST") return "bad-method";
  if (req.method === "POST" && !String(req.headers["content-type"] ?? "").startsWith("application/json")) {
    return "bad-body-type";
  }
  return null;
}
