import assert from "node:assert/strict";
import { test } from "node:test";
import { checkApps, DEFAULT_APPS, appForWindow, spokenNames } from "../src/apps.js";
import { grammarFor, normalize, parseCommand, resolveTarget } from "../src/commands.js";

const { apps } = checkApps(DEFAULT_APPS);
const names = spokenNames(apps, [{ id: 7, appId: null, label: "Blender" }]);

test("Josh's three examples parse and find their app", () => {
  for (const [said, id] of [
    ["Claudia, pull up the Claude desktop", "claude"],
    ["Claudia, open PowerShell", "powershell"],
    ["Claudia, open Chrome Remote Desktop", "remote-desktop"],
  ]) {
    const command = parseCommand(said);
    assert.equal(command.ok, true, said);
    assert.equal(command.action, "pullUp");
    const matches = resolveTarget(command.target, names);
    assert.deepEqual(matches.map((match) => match.id), [id], said);
  }
});

test("voice needs her name first, typing does not", () => {
  assert.deepEqual(parseCommand("open notepad"), { ok: false, reason: "no-wake" });
  assert.equal(parseCommand("open notepad", { requireWake: false }).ok, true);
  assert.equal(parseCommand("hey claudia please switch to notepad now").target, "notepad");
});

test("a new one is asked for in words", () => {
  assert.equal(parseCommand("claudia open a new notepad").action, "open");
  assert.equal(parseCommand("claudia close notepad").action, "close");
});

test("words that are not a command do nothing", () => {
  for (const said of [
    "claudia",
    "claudia run format c",
    "claudia delete everything",
    "claudia type hello in powershell",
    "claudia shut down",
    "claudia open",
    "",
  ]) {
    assert.equal(parseCommand(said).ok, false, said);
  }
});

test("a target must be an exact known name", () => {
  assert.deepEqual(resolveTarget("note", names), []);
  assert.deepEqual(resolveTarget("notepad exe c windows", names), []);
  assert.equal(resolveTarget("blender", names)[0].type, "window");
  assert.equal(resolveTarget("blender window", names)[0].id, 7);
});

test("the grammar holds only wake words, verbs, names and fixed phrases", () => {
  const grammar = grammarFor(names);
  assert.ok(grammar.names.includes("chrome remote desktop"));
  assert.ok(grammar.names.every((name) => name === normalize(name)));
  assert.deepEqual(Object.keys(grammar).sort(), ["fixed", "names", "verbs", "wake"]);
});

test("a remote desktop window is not mistaken for plain Chrome", () => {
  assert.equal(appForWindow({ process: "chrome.exe", title: "Chrome Remote Desktop" }, apps).id, "remote-desktop");
  assert.equal(appForWindow({ process: "chrome.exe", title: "News - Google Chrome" }, apps).id, "chrome");
  assert.equal(appForWindow({ process: "ApplicationFrameHost", title: "Calculator" }, apps), null);
  assert.equal(appForWindow({ process: "CalculatorApp.exe", title: "Calculator" }, apps).id, "calculator");
  assert.equal(appForWindow({ process: "blender.exe", title: "Blender" }, apps), null);
  // Windows 11 shows PowerShell inside the Terminal program, so the title decides.
  assert.equal(appForWindow({ process: "WindowsTerminal.exe", title: "Windows PowerShell" }, apps).id, "powershell");
  assert.equal(appForWindow({ process: "WindowsTerminal.exe", title: "Command Prompt" }, apps).id, "terminal");
  assert.equal(appForWindow({ process: "powershell.exe", title: "Administrator: build" }, apps).id, "powershell");
});

test("a bad apps entry is left out and named", () => {
  const { apps: kept, problems } = checkApps([
    { id: "ok", name: "Okay", run: { kind: "exe", file: "notepad.exe" } },
    { id: "script", name: "Script", run: { kind: "uri", uri: "javascript:alert(1)" } },
    { id: "file", name: "File", run: { kind: "uri", uri: "file:///c:/x.bat" } },
    { id: "quote", name: "Quote", run: { kind: "exe", file: 'a" & calc' } },
    { id: "shell", name: "Shell", run: { kind: "shell", file: "x" } },
    { id: "Bad Id", name: "Bad", run: { kind: "exe", file: "x.exe" } },
    { id: "ok", name: "Twice", run: { kind: "exe", file: "x.exe" } },
  ]);
  assert.deepEqual(kept.map((app) => app.id), ["ok"]);
  assert.equal(problems.length, 6);
});

test("an app's program must be a plain .exe name or a full path on a local drive", () => {
  const entry = (id, run) => ({ id, name: id, run: { kind: "exe", ...run } });
  const { apps: kept } = checkApps([
    entry("plain", { file: "notepad.exe" }),
    entry("full", { file: "C:\\Program Files\\App\\app.exe" }),
    entry("share", { file: "\\\\server\\share\\x.exe" }),
    entry("scheme", { file: "ms-msdt:/id" }),
    entry("script", { file: "run.bat" }),
    entry("up", { file: "..\\x.exe" }),
    entry("slash", { file: "tool.exe", args: ["C:\\folder\\"] }),
    entry("args", { file: "tool.exe", args: ["--new-window"] }),
  ]);
  assert.deepEqual(kept.map((app) => app.id), ["plain", "full", "args"]);
});

test("a name that holds a filler word is tried whole before the filler is dropped", () => {
  const names = [
    { spoken: "chrome", type: "app", id: "chrome", label: "Chrome" },
    { spoken: "chrome now", type: "app", id: "chrome-now", label: "Chrome Now" },
    { spoken: "the bat", type: "app", id: "bat", label: "The Bat" },
  ];
  const now = parseCommand("Claudia open Chrome Now");
  assert.equal(resolveTarget(now.targets, names)[0].id, "chrome-now");
  const bat = parseCommand("Claudia open The Bat");
  assert.equal(resolveTarget(bat.targets, names)[0].id, "bat");
  const plain = parseCommand("Claudia open the Chrome app now");
  assert.equal(plain.target, "chrome app");
  assert.equal(resolveTarget(plain.targets, names)[0].id, "chrome");
  assert.deepEqual(parseCommand("Claudia close now"), { ok: false, reason: "no-target" });
  assert.equal(parseCommand("Claudia show all windows please").action, "overview");
});
