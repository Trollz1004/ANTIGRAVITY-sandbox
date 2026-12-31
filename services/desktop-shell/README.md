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
- Close turns the microphone off, then closes the app.

## The figure is one file

Set `MISSION_OS_AVATAR` to a `.glb` or `.vrm` file to use another figure. With
nothing set it loads the studio mannequin in `assets/studio/mannequin`, which is
this repo's own CC0 work. A VRM figure uses its own blink and its humanoid
bones. A plain GLB needs bones named `head`, `neck`, `leftEye` and `rightEye`;
any it lacks are skipped.

Put no figure here unless its terms allow it to be shown in public and sold.

## Run it

```
npm ci
npm start
```

This opens a window, so on a shared PC start it only when the person at the
keyboard has agreed. `MISSION_OS_PAGE_URL` points the sign at the page server
when it is not at its usual local address; only an address on this PC is accepted.

## Checks

`npm test` checks the rules without opening a window: no focus, always on top,
the locked-down page, click-through areas, the sign's words, the local-only
helper address and the files the window may load.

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
