# AI notices

A lit sign at the top of Mission OS that says when the AI team needs the owner, and the list behind it. A post draft shows Note, Approve and Reject, like the owner's earlier Command Center board, with the same 30 sites.

## It posts nothing

Approve copies the words and opens the exact page. The owner pastes, posts, and presses "I posted it". There is no send button and no site sign-in here. A site gets a send button only when its official API or connector allows it and someone has checked the terms; that is a new change, not a setting.

`src/sites.js` holds who may write for each site and how it goes out:

- Free: Grok on X, Muse on Facebook, Instagram and Threads. They post there themselves and only report it.
- Paste: every other site. Reddit drafts come from Claude only.
- Write: Hacker News. Its [guidelines](https://news.ycombinator.com/newsguidelines.html) bar generated text, so the draft is notes and is never copied.

## Stream-Safe

While Stream-Safe Redaction is on, which is how the page starts, the page does not ask for notices at all. No name, word or count is on the page or on the floating sign. Notices wait in their folder. The open list has its own "Hide for stream" button.

## How an AI leaves a notice

Only from the owner's Windows PC. No key, no port.

```bash
node services/ai-notices/src/send.js notice.json      # prints a ref
node services/ai-notices/src/send.js --answer <ref>   # what the owner said
```

```json
{
  "kind": "post",
  "from": "Claude",
  "site": "reddit",
  "where": "r/techsupport",
  "title": "Reply about an old laptop",
  "text": "The words to paste.",
  "link": "https://www.reddit.com/r/techsupport/comments/..."
}
```

`kind` is `post` (a draft), `needs-you` (a question or a job; `site` is not used, `link` is optional) or `posted` (news from a free site). Files live in `%USERPROFILE%\MissionOS\ai-notices`: `inbox`, `open`, `answers`, `done`, `refused`. Nothing is deleted. A program that can't run Node may write `inbox/<ref>.json` itself; a ref is 6 to 60 small letters, digits and dashes.

The folder is outside AppData on purpose. Windows gives a program started inside a packaged app, such as the Claude desktop app, its own copy of AppData, so a notice left there could miss the page. To use another folder, set `MISSION_OS_NOTICES_DIR` to a full path for both the page server and the sender. A notice left in the earlier `%LOCALAPPDATA%\MissionOS\ai-notices` is not read any more: send it again.

Answers: `approved`, `posted-by-owner`, `not-posted`, `rejected`, `note` (with the words), `done`, `seen`, `refused` (with the reason). `approved` means the owner will post it by hand. It never lets an AI post.

## Safety rules

| Rule | Where |
| --- | --- |
| A notice is words on a screen. Nothing in it is run or followed. | `src/store.js`, the page shows plain text |
| A link must be plain https, and for a post it must be on that site. | `src/sites.js` |
| Keys, private addresses, user folder names and hidden characters are turned away. | `src/check.js` |
| An approval counts only for the words that were on the screen. | `rev` in `src/store.js` |
| Only this page, on this PC, may read or answer. | `../window-cards/src/guard.js` |

## Limits to know

- `from` is what the file says. Any program running as the owner could write any name, so read the words, not the name.
- Notices show while the Mission OS page is open. Nothing opens a window or takes the keyboard by itself.
- On top of other apps, the count shows as a strip under the ON AIR sign, while that sign is floating. A sign of its own waits for the planned Windows shell: the browser allows one floating window. The strip needs only `needsYou` from `src/notices/notices.ts`.
- A browser may slow a minimised page down, so a new count can take up to a minute to show.

## Tested

`npm test`, the type check, the build, and the screen in practice mode in Chromium on Linux. **Not yet run on Windows with the real folder.** Practice mode shows sample notices on any other system, or with `MISSION_OS_WINDOW_CARDS=demo`.

Approvals are remembered only while the page server runs. After a restart an approved draft is shown once more, with a line asking the owner to check that it is not already posted.
