// Decides whether a notice may be shown. Used by the sender and again by the
// helper, because anything can put a file in the inbox.

import { onSite, safeLink, siteById, TEAM } from "./sites.js";

export const KINDS = ["post", "needs-you", "posted"];
export const REF = /^[a-z0-9][a-z0-9-]{5,59}$/; // six or more, so never a reserved Windows name
const LIMITS = { title: 140, text: 6000, where: 120 };

// Things that must never be on a card that is about to be pasted in public.
const PRIVATE = [
  ["a key or token", /\b(?:gh[pousr]_|github_pat_|sk-|sk_live_|rk_live_|xox[abp]-|AKIA|AIza|EAAA)[A-Za-z0-9_-]{12,}/],
  ["a private key", /-----BEGIN [A-Z ]*PRIVATE KEY/],
  ["a private network address", /\b(?:10\.\d{1,3}|192\.168|172\.(?:1[6-9]|2\d|3[01])|127\.0)\.\d{1,3}\.\d{1,3}\b/],
  ["a user folder name", /[A-Za-z]:[\\/]+Users[\\/]+[^\\/\s%]+/i],
];
// Characters that draw text in a different order than it is copied, or not at all.
const HIDDEN = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u00ad\u034f\u061c\u115f\u1160\u180e\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\u3164\ufeff\uffa0]|[\u{e0000}-\u{e007f}\u{e0100}-\u{e01ef}]/u;

/** @returns {{notice: object} | {why: string}} */
export function checkNotice(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { why: "It is not a notice." };
  const { kind, from, link } = raw;
  if (!KINDS.includes(kind)) return { why: `kind must be one of: ${KINDS.join(", ")}.` };
  if (!TEAM.includes(from)) return { why: `from must be one of: ${TEAM.join(", ")}.` };

  const words = {};
  for (const [field, max] of Object.entries(LIMITS)) {
    const value = raw[field] ?? "";
    if (typeof value !== "string") return { why: `${field} must be text.` };
    const text = value.replace(/\r\n?/g, "\n").trim();
    if (text.length > max) return { why: `${field} is longer than ${max} characters.` };
    if (HIDDEN.test(text)) return { why: `${field} has hidden characters.` };
    for (const [name, pattern] of PRIVATE) if (pattern.test(text)) return { why: `${field} holds ${name}.` };
    words[field] = text;
  }
  if (!words.title) return { why: "title is missing." };

  let url = null;
  if (link != null && link !== "") {
    url = safeLink(link);
    if (!url) return { why: "link must be a plain https address." };
    for (const [name, pattern] of PRIVATE) if (pattern.test(link)) return { why: `link holds ${name}.` };
  }
  if (kind === "needs-you") return { notice: { kind, from, ...words, site: null, link: url?.href ?? null } };

  const site = siteById(raw.site);
  if (!site) return { why: "site is not on the list." };
  if (site.writers && !site.writers.includes(from)) return { why: `Only ${site.writers.join(" or ")} writes for ${site.name}.` };
  if (kind === "posted" && site.mode !== "free") return { why: `No AI posts on ${site.name}. Send it as a draft.` };
  if (!url) return { why: "link is missing: give the exact page or thread." };
  if (!onSite(url, site)) return { why: `link is not a ${site.name} address.` };
  if (kind === "post" && !words.text) return { why: "text is missing." };
  return { notice: { kind, from, ...words, site: site.id, link: url.href } };
}
