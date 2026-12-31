# Window cards helper

The part of Mission OS that lets Claudia open and switch windows on a Windows 11 PC, by mouse and by voice. The screen is the "Windows · Claudia" tab in `services/mission-control`.

## What it does

- Shows every open window as a large card with a live picture, and a row of the owner's apps.
- One press brings a window forward, or opens an app from the owner's list.
- "Claudia, pull up Claude", "Claudia, open PowerShell", "Claudia, open Chrome Remote Desktop" do the same by voice. So does the typed box.
- Closing a window always asks first, and only a press on the screen answers.

## Run it

```bash
cd services/mission-control
npm install
npm run dev      # then open the localhost address on the same PC
```

No install beyond that. On Windows the helper compiles one small C# file with the compiler that ships inside Windows, and listens with the speech engine inside Windows. Nothing is sent over the network. On any other system the tab shows practice windows.

From the top of the repo:

```bash
cd services/window-cards
npm test             # no Windows needed
npm run selftest     # Windows only: opens nothing, prints counts, never a window name
npm run livetest     # Windows only: opens one practice app, switches, closes it. Owner must agree first
```

## The safety rules, and where each one lives

| Rule | Where |
| --- | --- |
| Only four actions exist: list, open, switch, close. Nothing runs text. | `src/handler.js`, `bridge/WindowBridge.cs` |
| Speech can only pick a name from the owner's list or a window that is already open. Only apps on the list can be opened; an open window that is not listed can only be switched to or asked to close. The engine is given a fixed grammar and cannot hear a free sentence. | `src/commands.js`, `Listen` in the bridge |
| What gets opened comes from the owner's apps file, never from the words. | `src/apps.js`, `open` in `src/core.js` |
| Closing asks first. A voice cannot answer the question. The question times out. | `requestClose` and `confirm` in `src/core.js` |
| Close is a polite request to the app, so unsaved work can still be saved. No process is ever ended. | `WM_CLOSE` in the bridge |
| Only this page, on this PC, may call the helper. Other computers, other sites and look-alike addresses are refused. No extra port is opened. | `src/guard.js` |
| A window is acted on only if the bridge would list it itself. | `Listed` in the bridge |
| The microphone starts off, and turns off when the screen has been closed for five minutes. | `src/core.js` |
| Nothing is started as administrator. | `Open` in the bridge |

Left out on purpose in this version: power buttons (lock, sleep, restart), typing into other apps, and any change to the apps list from the screen.

## The owner's apps

Created on first run at `%LOCALAPPDATA%\MissionOS\window-cards\apps.json`. Each entry has a name, extra names to say, what to start (a program file, or an `https:`, `claude:` or `ms-settings:` address) and how to spot its window. A bad entry is skipped and named on the screen.

## How a window comes forward

Windows lets a program bring a window forward only if that program received the last input. The bridge first asks plainly. If the window is still behind, it sends one empty input event (no key, no movement) and asks again, the way Microsoft PowerToys does. It then reports what is really in front, and the screen says so plainly when Windows kept the window behind.

## Limits to know

- Never put the page server behind a tunnel, a remote-access forwarder or a reverse proxy. The helper refuses requests that carry a forwarder's headers, but a forwarder that hides them would make a far-away visitor look local.
- The Yes press before a close guards against voice and slips. It is checked by the page, so it does not stop a program already running as the owner.
- The microphone stays on while the screen is open, also behind other windows, so voice works with another app in front. It turns off when the screen or the floating sign is closed, five minutes later at the most if that message is lost, and when the page server stops. If a stop gets no answer, the helper program is ended, which closes the microphone for certain.
- While Stream-Safe Redaction at the top of the page is on, which is how the page starts, no live picture is asked for and no window title is shown, so a stream or a recording cannot show another window's contents. Names from the apps list and icons still show.
- Windows that share a name are numbered ("Chrome 1 of 2") on the cards, the choices and the close question, so they can be told apart with titles hidden.
- Leaving the Windows tab for another Mission OS tab turns the microphone off, and a mute press never waits behind another action.
- Commands leave the browser tab that shows this screen alone, and a close question names the window when titles are shown.
- The apps list is the owner's own file. A program there must be a plain name ending in .exe or a full path on a local drive.

## What has been tested, and what has not

Tested on Linux: the checks in `npm test`, the type check, the build, and the screen in practice mode at desktop and phone width.

Tested on Windows 11 (build 26300), read-only: the bridge compiles, lists open windows, makes pictures and icons, finds the speech library, and refuses a made-up window number.

Tested on Windows 11, live, once (`npm run livetest -- --mic`, with the owner away from the PC): opened Calculator and brought it forward, switched to the earlier window and back by button and by a typed sentence, asked before closing, closed only its own window, and started and stopped the microphone.

Tested on Windows 11 by the owner, by voice: "Claudia, open Notepad" was heard and acted on (the helper recorded source voice, result ok), and he reports a second spoken command worked with another window in front.

The live and voice tests above ran on earlier versions of this branch. The last commit run on Windows is 21aadf1: all of its tests passed there, and so did the read-only self check, which compiled the Windows helper (compile, window list, pictures, icons). On that commit the owner turned the real microphone on, floated the ON AIR sign and muted from it with the page minimized, and it worked. He also found a fault: "pull up Chrome" brought the floating sign forward, because Windows lists the sign as a Chrome window. The commit after it fixes that (the sign is told apart by being always on top under the page's own title, and is never a window to act on) and is checked on Linux only; its small change to the Windows helper has not been compiled on Windows yet. Not yet run on Windows by hand: bringing back a minimised window with the new non-waiting call, and the microphone paths for a start or stop that gets no answer.

**Not yet proven on Windows:** a spoken close followed by the Yes press; a judge's look at the screen with real windows beside its reference; and everything added after the first house review, which so far is checked on Linux and by reading only: the time limit on pictures of a frozen app, the new microphone stop and the forced stop behind it, the helper starting again after it ends, Stream-Safe hiding on the screen, numbered names for windows that share a name, and the floating ON AIR sign (never yet opened in a real browser).

