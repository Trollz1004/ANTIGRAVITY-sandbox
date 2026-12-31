// Every site a draft may be for, who may write for it, and how it goes out.
// This file is the only place that changes when a rule changes.
//
// mode "free"  - that site's own AI posts there itself and only tells the owner afterwards.
// mode "paste" - the owner approves, the text is copied, the page opens, the owner posts it.
// mode "write" - the site bars AI-written text. The draft is notes only and is never copied.
//
// There is no mode that posts for the owner. Nothing here can send anything to a site.

export const TEAM = ["Claude", "Gemini", "ChatGPT", "Grok", "Muse", "Hermes", "Buffy", "DeepAI Code"];

const site = (id, name, group, hosts, extra = {}) => ({ id, name, group, hosts, mode: "paste", writers: null, rule: "", ...extra });

export const SITES = [
  site("x", "X", "social", ["x.com", "twitter.com"], { mode: "free", writers: ["Grok"], rule: "Grok posts here by itself." }),
  site("facebook", "Facebook", "social", ["facebook.com"], { mode: "free", writers: ["Muse"], rule: "Muse posts here by itself." }),
  site("instagram", "Instagram", "social", ["instagram.com"], { mode: "free", writers: ["Muse"], rule: "Muse posts here by itself." }),
  site("threads", "Threads", "social", ["threads.com", "threads.net"], { mode: "free", writers: ["Muse"], rule: "Muse posts here by itself." }),
  site("reddit", "Reddit", "social", ["reddit.com"], { writers: ["Claude"], rule: "Only Claude drafts. You post it. Check the group's own rule on AI text." }),
  site("youtube", "YouTube", "social", ["youtube.com"], { rule: "No AI publishes here. You publish in Studio." }),
  site("linkedin", "LinkedIn", "social", ["linkedin.com"], { rule: "LinkedIn bars tools that post for you. You post it." }),
  site("tiktok", "TikTok", "social", ["tiktok.com"]),
  site("pinterest", "Pinterest", "social", ["pinterest.com"]),
  site("quora", "Quora", "social", ["quora.com"]),
  site("medium", "Medium", "social", ["medium.com"], { rule: "Medium wants AI help said in the first two paragraphs." }),
  site("substack", "Substack", "social", ["substack.com"]),
  site("producthunt", "Product Hunt", "social", ["producthunt.com"], { rule: "They want to hear from real people. Put it in your own words." }),
  site("indiehackers", "Indie Hackers", "social", ["indiehackers.com"]),
  site("nextdoor", "Nextdoor", "social", ["nextdoor.com"]),
  site("bluesky", "Bluesky", "social", ["bsky.app"]),
  site("mastodon", "Mastodon", "social", ["mastodon.social"]),
  site("discord", "Discord", "social", ["discord.com"]),
  site("telegram", "Telegram", "social", ["t.me", "web.telegram.org"]),
  site("devto", "DEV", "social", ["dev.to"], { rule: "Say AI helped. AI-written comments are not allowed." }),
  site("hashnode", "Hashnode", "social", ["hashnode.com"]),
  site("ebay", "eBay", "social", ["ebay.com"], { rule: "Listing text only. You list it." }),
  site("betalist", "BetaList", "directory", ["betalist.com"]),
  site("hackernews", "Show HN", "directory", ["news.ycombinator.com"], { mode: "write", rule: "Hacker News bars AI text. These are notes. Write it yourself." }),
  site("alternativeto", "AlternativeTo", "directory", ["alternativeto.net"]),
  site("saashub", "SaaSHub", "directory", ["saashub.com"]),
  site("startupbase", "StartupBase", "directory", ["startupbase.io"]),
  site("launchingnext", "Launching Next", "directory", ["launchingnext.com"]),
  site("sideprojectors", "SideProjectors", "directory", ["sideprojectors.com"]),
  site("uneed", "Uneed", "directory", ["uneed.best"]),
];

export const siteById = (id) => SITES.find((item) => item.id === id) ?? null;

/** Plain https on the usual port, with no user name hidden in the address. */
export function safeLink(link) {
  if (typeof link !== "string" || link.length > 600) return null;
  let url;
  try {
    url = new URL(link);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port || !url.hostname.includes(".")) return null;
  return url;
}

export const onSite = (url, item) => item.hosts.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`));
