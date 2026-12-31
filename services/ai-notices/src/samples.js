// Practice notices, for any PC that is not the owner's Windows PC.
export const SAMPLES = {
  "sample-1-reddit": {
    kind: "post", from: "Claude", site: "reddit", where: "r/techsupport", title: "Reply to a question about an old laptop",
    text: "If it still turns on, copy your files off first.\n\nThen sign out of your accounts and reset the laptop from Settings, System, Recovery. Take the drive out if you want to be extra safe.\n\nMost counties have a drop-off day for old electronics. Yours should be listed on the county website.",
    link: "https://www.reddit.com/r/techsupport/",
  },
  "sample-2-question": {
    kind: "needs-you", from: "Gemini", title: "The new video needs your eyes", text: "It is uploaded as private. Watch it, then publish it yourself in Studio.",
    link: "https://studio.youtube.com/",
  },
  "sample-3-hn": {
    kind: "post", from: "Claude", site: "hackernews", where: "Show HN", title: "Notes for a Show HN post",
    text: "What it does, in one line.\nWhy you built it.\nWhat is not finished yet.", link: "https://news.ycombinator.com/submit",
  },
  "sample-4-posted": {
    kind: "posted", from: "Grok", site: "x", title: "Posted about PC drop-off", text: "Old PC in the closet? We take it.", link: "https://x.com/",
  },
};
