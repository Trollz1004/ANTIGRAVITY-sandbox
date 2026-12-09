import { reactive } from "vue";

export type ReportMap = Record<string, any>;

export const REPORT_FILES = {
  lcmx: "lcm-x-report",
  everystate: "everystate-report",
  agency: "agency-roster-report",
  hermes: "hermes-plan-mode-report",
  css: "css-motion-report",
  lightx2v: "lightx2v-report",
  handoff: "handoff",
} as const;

export const appState = reactive({
  reports: {} as ReportMap,
  loading: true,
  errors: [] as string[],
  motion: true,
  redact: true,
  tab: 0,
});

const REDACTIONS: Array<[RegExp, string]> = [
  [/gh[pousr]_[A-Za-z0-9]{16,}/g, "gh*_«redacted»"],
  [/github_pat_[A-Za-z0-9_]{20,}/g, "github_pat_«redacted»"],
  [/apikey_[A-Za-z0-9_\-]{8,}/g, "apikey_«redacted»"],
  [/Bearer\s+[A-Za-z0-9._\-]{12,}/g, "Bearer «redacted»"],
  [/sk-[A-Za-z0-9]{16,}/g, "sk-«redacted»"],
];

/** Stream-safe redaction for anything echoed from raw CLI output. */
export function redact(text: string): string {
  if (!appState.redact) return text;
  return REDACTIONS.reduce((acc, [pattern, replacement]) => acc.replace(pattern, replacement), text);
}

export async function loadReports(): Promise<void> {
  appState.loading = true;
  appState.errors = [];
  const entries = Object.entries(REPORT_FILES);
  const results = await Promise.all(
    entries.map(async ([key, file]) => {
      try {
        const response = await fetch(`/eval-reports/nov29/${file}.json`, { cache: "no-store" });
        if (!response.ok) throw new Error(`HTTP ${response.status} for ${file}.json`);
        return [key, await response.json()] as const;
      } catch (error) {
        appState.errors.push(`${file}.json — ${(error as Error).message}`);
        return [key, null] as const;
      }
    }),
  );
  for (const [key, value] of results) appState.reports[key] = value;
  appState.loading = false;
}

/** Reveal-on-scroll using the same .is-visible contract as scroll-reveal.js. */
export function observeReveals(root: ParentNode = document): void {
  const items = Array.from(root.querySelectorAll<HTMLElement>(".anim-reveal"));
  if (!("IntersectionObserver" in window)) {
    items.forEach((el) => el.classList.add("is-visible"));
    return;
  }
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        }
      }
    },
    { threshold: 0.12, rootMargin: "0px 0px -6% 0px" },
  );
  items.forEach((el) => {
    el.classList.remove("is-visible");
    observer.observe(el);
  });
}
