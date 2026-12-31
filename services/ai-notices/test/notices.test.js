import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import http from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { checkNotice } from "../src/check.js";
import { createAiNotices, PREFIX, realRoot } from "../src/index.js";
import { SAMPLES } from "../src/samples.js";
import { SITES, TEAM } from "../src/sites.js";
import { createStore } from "../src/store.js";

const draft = { ...SAMPLES["sample-1-reddit"] };
const why = (change) => checkNotice({ ...draft, ...change }).why ?? "";

function setup() {
  const root = mkdtempSync(path.join(tmpdir(), "notices-test-"));
  const store = createStore({ root });
  const drop = (ref, value) => writeFileSync(path.join(root, "inbox", `${ref}.json`), typeof value === "string" ? value : JSON.stringify(value));
  const answer = (ref) => JSON.parse(readFileSync(path.join(root, "answers", `${ref}.json`), "utf8"));
  return { root, store, drop, answer };
}

test("every sample passes its own check", () => {
  for (const [ref, sample] of Object.entries(SAMPLES)) assert.ok(checkNotice(sample).notice, ref);
});

test("only Claude drafts for Reddit, and no AI may say it posted there", () => {
  for (const from of TEAM.filter((name) => name !== "Claude")) assert.match(why({ from }), /Only Claude writes for Reddit/);
  assert.match(why({ kind: "posted" }), /No AI posts on Reddit/);
});

test("only Grok on X and Muse on Meta may report a post they made", () => {
  assert.deepEqual(SITES.filter((site) => site.mode === "free").map((site) => [site.id, site.writers]), [
    ["x", ["Grok"]], ["facebook", ["Muse"]], ["instagram", ["Muse"]], ["threads", ["Muse"]],
  ]);
  const posted = { kind: "posted", title: "t", site: "x", link: "https://x.com/a/status/1" };
  assert.ok(checkNotice({ ...posted, from: "Grok" }).notice);
  assert.match(checkNotice({ ...posted, from: "Muse" }).why, /Only Grok/);
});

test("the list has the 22 social sites and 8 directories of the old board, each once", () => {
  assert.equal(SITES.filter((site) => site.group === "social").length, 22);
  assert.equal(SITES.filter((site) => site.group === "directory").length, 8);
  assert.equal(new Set(SITES.map((site) => site.id)).size, 30);
});

test("a link must be plain https and on the site it claims", () => {
  for (const link of [
    "javascript:alert(1)", "http://www.reddit.com/r/a", "https://reddit.com.evil.example/", "https://notreddit.com/",
    "https://reddit.com@evil.example/", "https://www.reddit.com:8443/", "file:///c:/x", "", undefined,
  ]) assert.match(why({ link }), /link/, String(link));
  assert.equal(why({ link: "https://old.reddit.com/r/a/comments/1/" }), "");
});

test("keys, private addresses, user folders and hidden characters are turned away", () => {
  assert.match(why({ text: "use " + "ghp_" + "a".repeat(36) }), /key or token/);
  assert.match(why({ text: "open " + ["192", "168", "1", "9"].join(".") }), /private network/);
  assert.match(why({ text: "in C:" + "\\Users\\" + "someone\\x" }), /user folder/);
  assert.match(why({ text: "abc\u202edef" }), /hidden/);
  for (const mark of ["\u200b", "\u00ad", "\u061c", "\u3164", "\uffa0", "\u{e0101}"]) assert.match(why({ title: `a${mark}b` }), /hidden/);
  assert.equal(why({ text: "Fine 👩‍🔧\nsecond line" }), "");
  assert.match(why({ text: "x".repeat(6001) }), /longer/);
  assert.match(why({ text: { a: 1 } }), /must be text/);
  assert.ok(checkNotice(null).why && checkNotice([]).why && why({ from: "Josh" }) && why({ kind: "run" }));
});

test("a draft goes from inbox to approved to posted by the owner, and the AI can read each answer", () => {
  const { root, store, drop, answer } = setup();
  drop("first-draft", draft);
  let [item] = store.list();
  assert.equal(item.status, "waiting");
  assert.equal(store.decide({ ...item, action: "posted" }).ok, false, "never posted before it is approved");
  assert.equal(store.decide({ ...item, action: "approve" }).ok, true);
  assert.equal(answer("first-draft").decision, "approved");
  assert.match(answer("first-draft").means, /not permission for an AI to post/);
  assert.equal(store.decide({ ...item, action: "approve" }).ok, false, "a second press on the old card does nothing");
  [item] = store.list();
  assert.equal(item.status, "approved");
  assert.equal(store.decide({ ...item, action: "posted" }).ok, true);
  assert.equal(answer("first-draft").decision, "posted-by-owner");
  assert.deepEqual(store.list(), []);
  assert.ok(existsSync(path.join(root, "done", "first-draft.json")));
});

test("reject, note, done and seen each reach the AI", () => {
  const { store, drop, answer } = setup();
  drop("draft-a", draft);
  drop("draft-b", draft);
  drop("ask-one", SAMPLES["sample-2-question"]);
  drop("news-one", SAMPLES["sample-4-posted"]);
  const by = Object.fromEntries(store.list().map((item) => [item.ref, item]));
  store.decide({ ...by["draft-a"], action: "reject" });
  assert.equal(store.decide({ ...by["draft-b"], action: "note", note: " " }).ok, false);
  store.decide({ ...by["draft-b"], action: "note", note: "shorter" });
  assert.equal(store.decide({ ...by["ask-one"], action: "approve" }).ok, false);
  assert.equal(store.decide({ ...by["ask-one"], action: "constructor" }).ok, false);
  store.decide({ ...by["ask-one"], action: "done" });
  store.decide({ ...by["news-one"], action: "seen" });
  assert.deepEqual(["draft-a", "draft-b", "ask-one", "news-one"].map((ref) => answer(ref).decision), ["rejected", "note", "done", "seen"]);
  assert.equal(answer("draft-b").note, "shorter");
});

test("words changed after they were shown can't be approved", () => {
  const { root, store, drop } = setup();
  drop("swap-me", draft);
  const [item] = store.list();
  const file = path.join(root, "open", "swap-me.json");
  writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, "utf8")), text: "Something else" }));
  assert.match(store.decide({ ...item, action: "approve" }).message, /changed/);
  assert.equal(store.decide({ ...item, ref: "../../x", action: "approve" }).ok, false);
});

test("a file that says approved is believed only for the words the owner approved here", () => {
  const { root, store, drop } = setup();
  drop("own-words", draft);
  store.decide({ ...store.list()[0], action: "approve" });
  assert.equal(store.list()[0].status, "approved");
  const file = path.join(root, "open", "own-words.json");
  writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, "utf8")), text: "Something else" }));
  let [item] = store.list();
  assert.deepEqual([item.status, item.again], ["waiting", true]);
  assert.equal(store.decide({ ...item, action: "posted" }).ok, false);
  assert.equal(store.decide({ ...item, action: "approve" }).ok, true);
  assert.deepEqual([store.list()[0].status, store.list()[0].again], ["approved", undefined]);
  [item] = createStore({ root }).list();
  assert.deepEqual([item.status, item.again], ["waiting", true], "a restart asks once more");
});

test("a stop halfway through taking a notice in never tells the AI it was refused", () => {
  const { root, store, drop } = setup();
  drop("two-steps", draft);
  store.list();
  drop("two-steps", draft); // as if the move out of the inbox never happened
  assert.equal(store.list().length, 1);
  assert.equal(existsSync(path.join(root, "answers", "two-steps.json")), false);
  assert.equal(existsSync(path.join(root, "inbox", "two-steps.json")), false);
  drop("two-steps", { ...draft, title: "Other words" });
  assert.equal(store.list()[0].title, draft.title);
  assert.equal(readdirSync(path.join(root, "refused")).length, 1);
});

test("a path that can't be read is passed on, not thrown", async () => {
  const handler = createAiNotices({ root: path.join(tmpdir(), "never-made") });
  for (const url of ["//", "//:0", "", undefined]) {
    let passed = 0;
    await handler({ url, method: "GET", headers: {}, socket: {} }, {}, () => (passed += 1));
    assert.equal(passed, 1, String(url));
  }
});

test("bad files are turned away and never stop the good ones", () => {
  const { root, store, drop, answer } = setup();
  drop("wrong-ai", { ...draft, from: "Grok" });
  drop("too-large", { ...draft, extra: "x".repeat(40_000) });
  drop("half-file", '{"kind":');
  drop("old-half", '{"kind":');
  utimesSync(path.join(root, "inbox", "old-half.json"), new Date(0), new Date(0));
  drop("BAD NAME", draft);
  const outside = path.join(root, "outside.json");
  writeFileSync(outside, JSON.stringify(draft));
  const link = path.join(root, "inbox", "linked-file.json");
  try {
    symlinkSync(outside, link);
  } catch (error) {
    // Windows lets few accounts link a file. A folder junction needs no such right and is a link all the same.
    if (error.code !== "EPERM") throw error;
    symlinkSync(path.join(root, "done"), link, "junction");
  }
  drop("good-one", draft);
  assert.deepEqual(store.list().map((item) => item.ref), ["good-one"]);
  assert.match(answer("wrong-ai").why, /Only Claude/);
  assert.match(answer("too-large").why, /too big/);
  assert.match(answer("old-half").why, /not JSON/);
  assert.ok(existsSync(path.join(root, "inbox", "half-file.json")), "a file still being written gets time");
  assert.equal(readdirSync(path.join(root, "refused")).length, 4);
});

test("a ref used twice never touches the first notice or its answer", () => {
  const { store, drop, answer } = setup();
  drop("same-ref", draft);
  store.decide({ ...store.list()[0], action: "reject" });
  drop("same-ref", { ...draft, title: "Second" });
  assert.deepEqual(store.list(), []);
  assert.equal(answer("same-ref").decision, "rejected");
});

test("no more than 40 wait at once; the rest stay in the inbox", () => {
  const { store, drop } = setup();
  for (let n = 0; n < 45; n += 1) drop(`many-${String(n).padStart(3, "0")}`, draft);
  assert.equal(store.list().length, 40);
  store.decide({ ...store.list()[0], action: "reject" });
  assert.equal(store.list().length, 40);
});

test("the real folder is used only on the owner's Windows PC, never in practice mode", () => {
  assert.equal(realRoot({ USERPROFILE: "x" }, "linux"), null);
  assert.equal(realRoot({ USERPROFILE: "x", MISSION_OS_WINDOW_CARDS: "demo" }, "win32"), null);
  assert.equal(realRoot({ MISSION_OS_NOTICES_DIR: tmpdir(), MISSION_OS_WINDOW_CARDS: "demo" }, "win32"), null);
});

test("the folder is outside AppData, which Windows gives a packaged app its own copy of", () => {
  assert.equal(realRoot({ USERPROFILE: "x", LOCALAPPDATA: "private-copy" }, "win32"), path.join("x", "MissionOS", "ai-notices"));
});

test("a folder that is not a full path is refused, because it would mean a different place for each program", () => {
  assert.throws(() => realRoot({ USERPROFILE: "x", MISSION_OS_NOTICES_DIR: "notices" }, "win32"), /full path/);
});

test("the page server and the sender use the same chosen folder", async () => {
  const { root } = setup();
  const file = path.join(root, "mine.json");
  writeFileSync(file, JSON.stringify(draft));
  const before = process.env.MISSION_OS_NOTICES_DIR;
  process.env.MISSION_OS_NOTICES_DIR = root;
  const server = http.createServer(createAiNotices());
  try {
    const ref = execFileSync(process.execPath, [fileURLToPath(new URL("../src/send.js", import.meta.url)), file], { encoding: "utf8" }).trim();
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const page = { "x-mission-os": "window-cards" };
    const state = await (await fetch(`http://127.0.0.1:${server.address().port}${PREFIX}/state`, { headers: page })).json();
    assert.deepEqual([state.demo, state.notices.map((item) => item.ref)], [false, [ref]]);
  } finally {
    if (before === undefined) delete process.env.MISSION_OS_NOTICES_DIR;
    else process.env.MISSION_OS_NOTICES_DIR = before;
    server.close();
  }
});

test("only the page on this PC gets in, and a refused request touches nothing", async () => {
  const root = path.join(mkdtempSync(path.join(tmpdir(), "notices-http-")), "store");
  const server = http.createServer(createAiNotices({ root }));
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${server.address().port}${PREFIX}`;
  const page = { "x-mission-os": "window-cards" };
  try {
    assert.equal((await fetch(`${base}/state`)).status, 403);
    assert.equal((await fetch(`${base}/state`, { headers: { ...page, origin: "https://evil.example" } })).status, 403);
    assert.equal(existsSync(root), false);
    const state = await (await fetch(`${base}/state`, { headers: page })).json();
    assert.deepEqual([state.demo, state.notices, state.sites.length], [false, [], 30]);
    const post = (body) => fetch(`${base}/decide`, { method: "POST", headers: { ...page, "content-type": "application/json" }, body });
    assert.equal((await post("{")).status, 400);
    assert.equal((await post("{}")).status, 400);
    assert.equal((await post(JSON.stringify({ x: "y".repeat(9000) }))).status, 400);
    assert.equal((await (await post(JSON.stringify({ ref: "nothing-here", rev: "a", action: "approve" }))).json()).ok, false);
    assert.equal((await fetch(`${base}/send`, { method: "POST", headers: { ...page, "content-type": "application/json" }, body: "{}" })).status, 404);
  } finally {
    server.close();
  }
});

test("the sender leaves a notice, prints its ref and reads the answer", () => {
  const { root, store } = setup();
  const file = path.join(root, "mine.json");
  const run = (...args) =>
    execFileSync(process.execPath, [fileURLToPath(new URL("../src/send.js", import.meta.url)), ...args], {
      env: { ...process.env, MISSION_OS_NOTICES_DIR: root }, encoding: "utf8", stdio: "pipe",
    }).trim();
  writeFileSync(file, JSON.stringify(draft));
  const ref = run(file);
  assert.match(run("--answer", ref), /no answer yet/);
  store.decide({ ...store.list()[0], action: "reject" });
  assert.equal(JSON.parse(run("--answer", ref)).decision, "rejected");
  writeFileSync(file, JSON.stringify({ ...draft, from: "Muse" }));
  assert.throws(() => run(file), /Only Claude/);
});
