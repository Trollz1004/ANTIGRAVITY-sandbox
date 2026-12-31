# Desktop shell: the floating figure

A small desktop app. It puts the Mission OS figure and the ON AIR sign in one
see-through window that floats over every other app.

## What it does

- Floats above other windows with no frame and no background.
- Never takes the keyboard. The window cannot be focused, so typing stays in the app you are using.
- Clicks pass through everywhere except the figure and the two buttons.
- Drag the figure to move her. Her place is remembered and she cannot be lost off screen.
- She breathes, blinks, and turns her head toward the mouse wherever it is on the screen.
- The ON AIR sign shows the microphone state from the Mission OS page server on this PC and switches it with one press. It uses the page's own four signs. It says OFF AIR only when the helper itself reports the microphone off. With no answer it says CHECK MIC.
- If something else turns the microphone on, such as the page or a voice command, the sign can take about 1 second to show it, or about 2.5 if the helper is slow.
- A press while the sign says ONE MOMENT waits for that change and then mutes.
- A press acts on the word that was on the sign. Only a steady OFF AIR turns the microphone on; any other word mutes.
- Close turns the microphone off and reads that back before the app goes. If the helper does not confirm it, the app stays and the sign says so; a second Close leaves anyway.
- The page keeps telling the app it is showing the sign. If it stops for three seconds, crashes or hangs, the app turns the microphone off, starts the page again once, and quits if that does not help. The page in turn stops showing a word it has not heard for three seconds.
- The sign and Close do not depend on the figure. On a PC that cannot draw 3D they still work, and a note says the figure is missing.
- While the page is alive the helper counts the microphone as watched, because the sign is on screen. So the helper's rule that turns an unwatched microphone off after five minutes does not act; closing the app hands that rule back.
- `MISSION_OS_SHELL_MIC=off` starts it with the microphone left out: the sign reads NO MIC and the helper is never called.
- A figure that brings its own standing motion plays it, and the head turn is laid over it.

## The figure is one file

Set `MISSION_OS_AVATAR` to a `.glb` or `.vrm` file to use another figure. With
nothing set it loads the studio mannequin in `assets/studio/mannequin`, which is
this repo's own CC0 work. A VRM figure uses its own blink and its humanoid
bones. A plain GLB needs bones named `head`, `neck`, `leftEye` and `rightEye`;
any it lacks are skipped. Game rig names such as `DEF-head` are understood too.

Put no figure here unless its terms allow it to be shown in public and sold.

## Run it

```
cd services/desktop-shell
npm ci
npm start
```

If `npm ci` did not fetch the Electron program, `node node_modules/electron/install.js`
fetches it and checks it, so the first start does not sit downloading.

This opens a window, so on a shared PC start it only when the person at the
keyboard has agreed. `MISSION_OS_PAGE_URL` points the sign at the page server
when it is not at its usual local address; only an address on this PC is accepted.

## Checks

`npm test` checks the rules without opening a window: no focus, always on top,
the locked-down page, click-through areas, the sign's words, the local-only
helper address and the files the window may load.

`MISSION_OS_SHELL_FACTS=<file>` makes a normal run write what the window says
about itself every two seconds: focused or not, on top, its place, whether
clicks pass through. No pictures and no words from the screen.

`MISSION_OS_SHELL_PROOF=<folder>` starts the app, saves pictures of the window
with the mouse in set places, writes what the window reported and closes.

## What is proven, and where

- On a Linux virtual screen: the figure loads, turns to the mouse and blinks; the sign reads the practice-mode helper and sends a press; the window reports not focused, not focusable and on top.
- Not yet run on Windows: the see-through background, click-through, staying above full-screen apps, dragging on a scaled screen, and the sign with a real microphone.

## Known limits

- The buttons cannot be reached by keyboard, because the window never takes focus. A shortcut key for mute is the next step.
- The click area of the figure is a box around her, not her outline.
- No lip sync, voice, tools or memory yet.

## Parts

Electron, three.js and @pixiv/three-vrm, each under the MIT licence. The
window's behaviour was designed after studying how the AIRI desktop app
(moeru-ai/airi, MIT) floats its figure. No AIRI code, figure or art is in here.
