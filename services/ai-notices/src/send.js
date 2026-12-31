// How an AI on this PC reaches the owner. Needs no key and opens no port.
//
//   node src/send.js notice.json          leave a notice, prints its ref
//   node src/send.js --answer <ref>       read what the owner said
//
// The notice file holds: kind (post, needs-you, posted), from, title, text,
// and for a post also site, link and where. See README.md.

import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { checkNotice, REF } from "./check.js";
import { realRoot } from "./index.js";

const stop = (text) => {
  console.error(text);
  process.exit(1);
};
let root;
try {
  root = realRoot();
} catch (error) {
  stop(error.message);
}
if (!root) stop("Run this on the owner's Windows PC, with practice mode off.");
const [first, second] = process.argv.slice(2);

if (first === "--answer") {
  if (!REF.test(second ?? "")) stop("Give the ref that was printed when you sent it.");
  const file = path.join(root, "answers", `${second}.json`);
  console.log(existsSync(file) ? readFileSync(file, "utf8").trim() : JSON.stringify({ ref: second, decision: "no answer yet" }));
} else {
  if (!first) stop("Give the notice file, or --answer and a ref.");
  let raw;
  try {
    raw = JSON.parse(readFileSync(first, "utf8").replace(/^\ufeff/, ""));
  } catch {
    stop("That file could not be read as JSON.");
  }
  const { notice, why } = checkNotice(raw);
  if (why) stop(`Not sent. ${why}`);
  const ref = `n-${randomUUID()}`;
  const inbox = path.join(root, "inbox");
  mkdirSync(inbox, { recursive: true });
  // Written under another name first, so the screen never reads half a file.
  writeFileSync(path.join(inbox, `${ref}.tmp`), JSON.stringify(notice));
  renameSync(path.join(inbox, `${ref}.tmp`), path.join(inbox, `${ref}.json`));
  console.log(ref);
}
