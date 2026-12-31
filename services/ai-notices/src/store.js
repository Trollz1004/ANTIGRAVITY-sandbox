// The inbox is a folder. An AI on this PC leaves one small file; the helper
// checks it, holds it, and writes the owner's answer back as another file.
//
//   inbox/<ref>.json     left by an AI
//   open/<ref>.json      waiting for the owner
//   answers/<ref>.json   what the owner said, for that AI to read
//   done/<ref>.json      finished, kept as the record
//   refused/             turned away, kept as the record

import { createHash } from "node:crypto";
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { checkNotice, REF } from "./check.js";

const MAX_FILE = 32 * 1024;
const MAX_OPEN = 40;
const HALF_WRITTEN_MS = 10_000;
const FOLDERS = ["inbox", "open", "answers", "done", "refused"];

/** What the owner may answer, by where the notice stands. */
const ACTIONS = {
  "post:waiting": { approve: "approved", reject: "rejected", note: "note" },
  "post:approved": { posted: "posted-by-owner", dropped: "not-posted" },
  "needs-you:waiting": { done: "done", note: "note" },
  "posted:waiting": { seen: "seen" },
};

const sameNotice = (a, b) => Boolean(b) && Object.keys(a).every((key) => a[key] === b[key]);
const rev = (item) => createHash("sha256").update(JSON.stringify(item)).digest("hex").slice(0, 16);

export function createStore({ root, now = Date.now }) {
  const at = (folder, name = "") => path.join(root, folder, name);
  for (const folder of FOLDERS) mkdirSync(at(folder), { recursive: true });

  // What the owner approved, word for word. Kept in memory, because any program
  // on this PC can write "approved" into a file. A restart asks him once more.
  const approved = new Map();

  function save(file, value) {
    writeFileSync(`${file}.tmp`, JSON.stringify(value, null, 2) + "\n");
    renameSync(`${file}.tmp`, file);
  }
  function answer(ref, decision, extra = {}) {
    save(at("answers", `${ref}.json`), { ref, decision, at: new Date(now()).toISOString(), ...extra });
  }
  function refuse(name, ref, why) {
    renameSync(at("inbox", name), at("refused", `${now()}-${name.replace(/[^\w.-]/g, "_").slice(-90)}`));
    // Never write over the answer to an earlier notice that used the same ref.
    if (ref && !existsSync(at("answers", `${ref}.json`))) answer(ref, "refused", { why });
  }

  function takeIn() {
    let room = MAX_OPEN - readdirSync(at("open")).filter((name) => name.endsWith(".json")).length;
    for (const name of readdirSync(at("inbox")).filter((item) => item.endsWith(".json")).sort()) {
      if (room <= 0) return;
      const file = at("inbox", name);
      const ref = REF.test(name.slice(0, -5)) ? name.slice(0, -5) : null;
      try {
        const info = lstatSync(file);
        if (!info.isFile()) continue; // a link or folder is never followed
        if (!ref) refuse(name, null, "The file name is not a ref.");
        else if (info.size > MAX_FILE) refuse(name, ref, "The file is too big.");
        else if (existsSync(at("done", `${ref}.json`))) refuse(name, ref, "That ref was used before.");
        else {
          let raw;
          try {
            raw = JSON.parse(readFileSync(file, "utf8").replace(/^\ufeff/, ""));
          } catch {
            // It may still be being written. Give it a moment before turning it away.
            if (now() - info.mtimeMs > HALF_WRITTEN_MS) refuse(name, ref, "The file is not JSON.");
            continue;
          }
          const { notice, why } = checkNotice(raw);
          if (why) refuse(name, ref, why);
          else if (existsSync(at("open", `${ref}.json`))) {
            // The same words again means a stop came between the two steps below: finish the move.
            if (sameNotice(notice, read(ref))) renameSync(file, at("inbox", `${ref}.taken`));
            else refuse(name, ref, "That ref was used before.");
          } else {
            // Checked copy first, then the original leaves the inbox under the same ref.
            save(at("open", `${ref}.json`), { ref, status: "waiting", at: now(), ...notice });
            renameSync(file, at("inbox", `${ref}.taken`));
            room -= 1;
          }
        }
      } catch {
        // One bad file never stops the others. It is tried again next time.
      }
    }
  }

  function read(ref) {
    try {
      const item = JSON.parse(readFileSync(at("open", `${ref}.json`), "utf8"));
      // Checked again: the folder is open to every program on this PC.
      const { notice } = checkNotice(item);
      if (!notice || !ACTIONS[`${notice.kind}:${item.status}`]) return null;
      const now = { ref, status: item.status, at: Number(item.at) || 0, ...notice };
      if (now.status === "approved" && approved.get(ref) !== rev(now)) return { ...now, status: "waiting", again: true };
      return now;
    } catch {
      return null;
    }
  }

  return {
    list() {
      takeIn();
      return readdirSync(at("open"))
        .filter((name) => name.endsWith(".json") && REF.test(name.slice(0, -5)))
        .map((name) => read(name.slice(0, -5)))
        .filter(Boolean)
        .sort((a, b) => a.at - b.at || a.ref.localeCompare(b.ref))
        .map((item) => ({ ...item, rev: rev(item) }));
    },

    /** rev proves the answer is about the very words that were on the screen. */
    decide({ ref, rev: seen, action, note = "" }) {
      const item = REF.test(ref) ? read(ref) : null;
      if (!item) return { ok: false, message: "That notice is gone." };
      if (rev(item) !== seen) return { ok: false, message: "That notice changed. Read it again first." };
      const choices = ACTIONS[`${item.kind}:${item.status}`];
      if (!Object.hasOwn(choices, action)) return { ok: false, message: "That can't be done with this notice." };
      const words = String(note).trim().slice(0, 1000);
      if (action === "note" && !words) return { ok: false, message: "Write the note first." };

      const file = at("open", `${ref}.json`);
      const decision = choices[action];
      if (action === "approve") {
        const { again, ...yes } = item;
        yes.status = "approved";
        approved.set(ref, rev(yes));
        save(file, yes);
        answer(ref, decision, { means: "The owner posts it by hand. This is not permission for an AI to post it." });
        return { ok: true, message: "Approved. It is not posted until you paste it." };
      }
      save(at("done", `${ref}.json`), { ...item, status: decision, note: words, answeredAt: now() });
      answer(ref, decision, action === "note" ? { note: words } : {});
      renameSync(file, at("done", `${ref}.closed`));
      return { ok: true, message: { note: "Note sent back.", reject: "Rejected.", posted: "Marked as posted by you." }[action] ?? "Done." };
    },
  };
}
