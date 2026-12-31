import { computed, reactive, watch } from "vue";

import { appState } from "../store";

/**
 * What the AI team wants the owner to see. One copy for the whole page, so the
 * lit sign, the open list and the floating sign always agree.
 *
 * Stream-Safe wins over everything: while it is on, this page does not even ask
 * the helper, so no name, word or count can reach a stream. Notices wait in
 * their folder and appear when it is turned off.
 */
export type Notice = {
  ref: string;
  rev: string;
  kind: "post" | "needs-you" | "posted";
  status: "waiting" | "approved";
  /** Marked approved earlier, but not by a press this server saw. Asked again. */
  again?: boolean;
  at: number;
  from: string;
  site: string | null;
  where: string;
  title: string;
  text: string;
  link: string | null;
};
export type Site = { id: string; name: string; group: "social" | "directory"; mode: "free" | "paste" | "write"; writers: string[] | null; rule: string };

const API = "/api/ai-notices";
const PAGE = { "X-Mission-OS": "window-cards" };
const POLL_MS = 3000;

export const notices = reactive({
  list: [] as Notice[],
  sites: [] as Site[],
  demo: false,
  trouble: "",
  loaded: false,
  open: false,
});

/** Only what waits on the owner counts. "Posted" news does not. */
export const needsYou = computed(() => (appState.redact ? 0 : notices.list.filter((item) => item.kind !== "posted").length));

let abort: AbortController | null = null;
let timer = 0;

function clear() {
  abort?.abort();
  abort = null;
  Object.assign(notices, { list: [], sites: [], demo: false, trouble: "", loaded: false, open: false });
}

export async function refresh() {
  if (appState.redact) return;
  abort?.abort();
  const mine = (abort = new AbortController());
  try {
    const response = await fetch(`${API}/state`, { headers: PAGE, cache: "no-store", signal: mine.signal });
    const data = await response.json();
    // Turned on, or asked again, while this answer was on its way: drop it.
    if (mine.signal.aborted || appState.redact) return;
    if (!response.ok) throw new Error(data.error);
    Object.assign(notices, { list: data.notices, sites: data.sites, demo: data.demo, trouble: "", loaded: true });
  } catch (error) {
    if (mine.signal.aborted || appState.redact) return;
    const away = ["not-this-pc", "bad-host", "forwarded"].includes((error as Error).message);
    notices.trouble = away ? "Notices only work on the PC itself." : "The notices helper is not answering.";
    notices.list = [];
  }
}

export async function decide(item: Notice, action: string, note = ""): Promise<{ ok: boolean; message: string }> {
  try {
    const response = await fetch(`${API}/decide`, {
      method: "POST",
      headers: { ...PAGE, "Content-Type": "application/json" },
      body: JSON.stringify({ ref: item.ref, rev: item.rev, action, note }),
    });
    if (!response.ok) throw new Error();
    const result = await response.json();
    await refresh();
    return result;
  } catch {
    return { ok: false, message: "That was not saved. Try again." };
  }
}

/** Called once by the page. */
export function startNotices() {
  // Sync: the words leave the screen in the same moment the switch is pressed.
  watch(() => appState.redact, (hidden) => (hidden ? clear() : void refresh()), { immediate: true, flush: "sync" });
  timer ||= window.setInterval(() => void refresh(), POLL_MS);
}
