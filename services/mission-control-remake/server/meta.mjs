import { readFileSync } from "node:fs";

export const META_AGENT_ID = "cosmo-muse-meta";
export const META_REQUIRED_HEARTBEAT = [
  "posts_live",
  "affiliate_bites",
  "group_rule_status",
  "account_integrity",
  "stalls",
  "cost",
];
export const META_GROUP_STATUSES = ["promotion_allowed", "participation_only", "unclear"];
export const META_CARD_KINDS = ["money", "refund", "case", "account_security", "direct_message"];

const HEARTBEAT_WARN_SEC = 300;
const HEARTBEAT_CRITICAL_SEC = 900;
const DEFAULT_WARN_PERCENT = 80;

/** Load the forbidden word list from an external file at runtime. */
function loadForbiddenWords() {
  const path = process.env.MC_FORBIDDEN_WORDS_PATH;
  if (!path) {
    throw new Error("MC_FORBIDDEN_WORDS_PATH environment variable is not set. The copy validator requires a path to the forbidden word list file.");
  }
  try {
    const content = readFileSync(path, "utf8");
    return JSON.parse(content);
  } catch (error) {
    throw new Error(`Failed to load forbidden word list from ${path}: ${error.message}`);
  }
}

/** Get forbidden word patterns, cached after first load. */
let forbiddenWordsCache = null;
function getForbiddenWords() {
  if (!forbiddenWordsCache) {
    forbiddenWordsCache = loadForbiddenWords();
  }
  return forbiddenWordsCache;
}

const iso = (ms) => new Date(ms).toISOString();
const parseTime = (value) => {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  const parsed = Date.parse(String(value ?? ""));
  return Number.isFinite(parsed) ? parsed : null;
};
const toIso = (value, now) => {
  if (typeof value === "number" && Number.isFinite(value)) return iso(value);
  const parsed = parseTime(value);
  return iso(parsed ?? now);
};
const agoIso = (now, minutes) => iso(now - (Number(minutes) || 0) * 60_000);
const cleanCount = (value) => {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
};
const stringList = (value) => (Array.isArray(value) ? value.map((item) => String(item)) : []);
const blockedList = (value) =>
  Array.isArray(value)
    ? value.map((item) =>
        typeof item === "string"
          ? { text: item, oneTap: "" }
          : { text: String(item?.text ?? ""), oneTap: String(item?.oneTap ?? "") },
      )
    : [];

function cleanReport(raw, now) {
  if (raw === null || typeof raw !== "object") return {};
  const str = (value) => (typeof value === "string" ? value : "");
  return {
    weekLabel: str(raw.weekLabel ?? raw.week_label),
    updatedAt: iso(now),
    outcome: str(raw.outcome),
    affiliate: str(raw.affiliate),
    roomsOpened: stringList(raw.roomsOpened ?? raw.rooms_opened),
    roomsClosed: stringList(raw.roomsClosed ?? raw.rooms_closed),
    integrity: str(raw.integrity),
    tried: str(raw.tried),
    cost: str(raw.cost),
    blocked: blockedList(raw.blocked),
  };
}

export function buildMetaState(seedMeta = {}, now = Date.now()) {
  const countersIn = seedMeta.counters ?? {};
  const receipts = (seedMeta.receipts ?? []).map((r, index) => {
    const id = String(r.id ?? `rcpt-${String(index + 1).padStart(2, "0")}`);
    return {
      id,
      action: String(r.action ?? "meta.action"),
      lane: "meta",
      agentId: META_AGENT_ID,
      at: agoIso(now, r.atAgoMin ?? 0),
      summary: String(r.summary ?? ""),
      receiptLink: String(r.receiptLink ?? `/receipts/meta/actions/${id}`),
      traceId: String(r.traceId ?? `meta-trace-${id}`),
    };
  });
  const posts_live = (seedMeta.posts_live ?? []).map((p, index) => {
    const id = String(p.id ?? `post-${101 + index}`);
    return {
      id,
      platform: String(p.platform ?? ""),
      target: String(p.target ?? p.group ?? p.page ?? ""),
      url: String(p.url ?? `/receipts/meta/posts/${id}`),
      postedAt: agoIso(now, p.postedAgoMin ?? 0),
      tags: stringList(p.tags),
      commentTags: stringList(p.commentTags ?? p.comment_tags),
      image: String(p.image ?? ""),
      copy: String(p.copy ?? ""),
      receiptLink: String(p.receiptLink ?? `/receipts/meta/posts/${id}`),
      traceId: String(p.traceId ?? `meta-trace-${id}`),
      agentId: META_AGENT_ID,
    };
  });
  const affiliate_bites = (seedMeta.affiliate_bites ?? []).map((b, index) => ({
    id: String(b.id ?? `bite-${String(index + 1).padStart(2, "0")}`),
    creator: String(b.creator ?? ""),
    group: String(b.group ?? ""),
    interest: String(b.interest ?? ""),
    replyStatus: String(b.replyStatus ?? ""),
    at: agoIso(now, b.atAgoMin ?? 0),
  }));
  const group_rule_status = (seedMeta.group_rule_status ?? []).map((g) => ({
    group: String(g.group ?? ""),
    platform: String(g.platform ?? "Facebook"),
    status: META_GROUP_STATUSES.includes(g.status) ? g.status : "unclear",
    basis: String(g.basis ?? ""),
    lastVerifiedLive: String(g.lastVerifiedLive ?? ""),
  }));
  const rawIntegrity = seedMeta.account_integrity ?? {};
  const account_integrity = {
    spamAdds: cleanCount(rawIntegrity.spamAdds),
    flags: cleanCount(rawIntegrity.flags),
    appeals: cleanCount(rawIntegrity.appeals),
    cleanRecord: String(rawIntegrity.cleanRecord ?? "unknown"),
    note: String(rawIntegrity.note ?? ""),
    lastCheckedAt: agoIso(now, rawIntegrity.checkedAgoMin ?? 0),
  };
  const stalls = (seedMeta.stalls ?? []).map((s, index) => {
    const id = String(s.id ?? `stall-${String(index + 1).padStart(2, "0")}`);
    return {
      id,
      kind: String(s.kind ?? "stall"),
      status: String(s.status ?? "open"),
      target: String(s.target ?? ""),
      summary: String(s.summary ?? ""),
      attemptedText: String(s.attemptedText ?? ""),
      cardId: s.cardId ? String(s.cardId) : null,
      retryKey: s.retryKey ? String(s.retryKey) : null,
      at: agoIso(now, s.atAgoMin ?? 0),
      receiptLink: String(s.receiptLink ?? `/receipts/meta/stalls/${id}`),
      traceId: String(s.traceId ?? `meta-trace-${id}`),
      agentId: META_AGENT_ID,
    };
  });
  const approval_cards = (seedMeta.approval_cards ?? []).map((c, index) => {
    const id = String(c.id ?? `card-${101 + index}`);
    const expiresInMin = Number(c.expiresInMin ?? 30);
    return {
      id,
      kind: String(c.kind ?? "money"),
      title: String(c.title ?? ""),
      summary: String(c.summary ?? ""),
      exactText: String(c.exactText ?? ""),
      status: String(c.status ?? "pending"),
      createdAt: agoIso(now, c.createdAgoMin ?? 0),
      expiresAt: iso(now + (Number.isFinite(expiresInMin) ? expiresInMin : 30) * 60_000),
      decidedAt: c.decidedAt ?? null,
      decidedBy: c.decidedBy ?? null,
      receiptLink: String(c.receiptLink ?? `/receipts/meta/cards/${id}`),
      traceId: String(c.traceId ?? `meta-trace-${id}`),
      agentId: META_AGENT_ID,
    };
  });
  const cleanups = (seedMeta.cleanups ?? []).map((c, index) => {
    const id = String(c.id ?? `clean-${String(index + 1).padStart(2, "0")}`);
    return {
      id,
      action: String(c.action ?? "Cleanup completed"),
      scope: String(c.scope ?? ""),
      target: String(c.target ?? ""),
      summary: String(c.summary ?? ""),
      removed: stringList(c.removed),
      status: String(c.status ?? "completed"),
      at: agoIso(now, c.atAgoMin ?? 0),
      agentId: META_AGENT_ID,
      receiptLink: String(c.receiptLink ?? `/receipts/meta/cleanups/${id}`),
      traceId: String(c.traceId ?? `meta-trace-${id}`),
    };
  });
  const rawCost = seedMeta.cost ?? {};
  const cost = {
    used: Number(rawCost.used) || 0,
    cap: Number(rawCost.cap) || 0,
    burnPerDay: Number(rawCost.burnPerDay) || 0,
    warnAtPercent: Number.isFinite(Number(rawCost.warnAtPercent)) ? Number(rawCost.warnAtPercent) : DEFAULT_WARN_PERCENT,
    unit: String(rawCost.unit ?? "USD"),
    note: String(rawCost.note ?? ""),
  };
  const rawReport = seedMeta.weekly_report;
  const weekly_report = rawReport
    ? { ...cleanReport(rawReport, now), updatedAt: agoIso(now, rawReport.updatedAgoMin ?? 0) }
    : {};
  const rawMetrics = seedMeta.metrics ?? {};
  const metrics = {
    pickups_booked: cleanCount(rawMetrics.pickups_booked),
    visitors: cleanCount(rawMetrics.visitors),
    sign_ups: cleanCount(rawMetrics.sign_ups),
  };
  return {
    lastHeartbeatAt: agoIso(now, seedMeta.heartbeat?.atAgoMin ?? 1),
    metrics,
    posts_live,
    affiliate_bites,
    group_rule_status,
    account_integrity,
    stalls,
    approval_cards,
    cleanups,
    cost,
    weekly_report,
    receipts,
    counters: {
      nextCardNumber: Number(countersIn.nextCardNumber) || 101 + approval_cards.length,
      nextReceiptNumber: Number(countersIn.nextReceiptNumber) || receipts.length + 1,
      nextCleanupNumber: Number(countersIn.nextCleanupNumber) || cleanups.length + 1,
      nextStallNumber: Number(countersIn.nextStallNumber) || stalls.length + 1,
      nextPostNumber: Number(countersIn.nextPostNumber) || 104,
    },
  };
}

function ensureMeta(meta, now) {
  if (!meta || typeof meta !== "object") return buildMetaState({}, now);
  meta.posts_live ??= [];
  meta.affiliate_bites ??= [];
  meta.group_rule_status ??= [];
  meta.stalls ??= [];
  meta.approval_cards ??= [];
  meta.cleanups ??= [];
  meta.receipts ??= [];
  meta.metrics ??= { pickups_booked: 0, visitors: 0, sign_ups: 0 };
  meta.counters ??= {};
  meta.counters.nextCardNumber ??= 101 + meta.approval_cards.length;
  meta.counters.nextReceiptNumber ??= meta.receipts.length + 1;
  meta.counters.nextCleanupNumber ??= meta.cleanups.length + 1;
  meta.counters.nextStallNumber ??= meta.stalls.length + 1;
  meta.counters.nextPostNumber ??= 104;
  return meta;
}

export function costView(raw = {}, config = {}) {
  const used = Math.max(0, Number(raw.used) || 0);
  const cap = Math.max(0, Number(raw.cap) || 0);
  const burnPerDay = Math.max(0, Number(raw.burnPerDay) || 0);
  const warnAtPercent = Number.isFinite(Number(raw.warnAtPercent))
    ? Number(raw.warnAtPercent)
    : Number(config.costRules?.warnAtPercent ?? DEFAULT_WARN_PERCENT);
  const percent = cap > 0 ? Math.round((used / cap) * 1000) / 10 : 0;
  const level = cap > 0 && used >= cap ? "over" : percent >= warnAtPercent ? "warn" : "ok";
  const remaining = Math.max(0, Math.round((cap - used) * 100) / 100);
  return {
    used,
    cap,
    unit: String(raw.unit ?? "USD"),
    percent,
    burnPerDay,
    warnAtPercent,
    remaining,
    daysToCap: burnPerDay > 0 ? Math.max(0, Math.round((remaining / burnPerDay) * 10) / 10) : null,
    level,
    note: String(raw.note ?? ""),
    warning:
      level === "over"
        ? `Meta lane has reached its usage cap (${percent}%).`
        : level === "warn"
          ? `Meta lane is at ${percent}% of its cap. Warn before the cap, not after.`
          : "",
  };
}

export function reportIsEmpty(report) {
  if (!report || typeof report !== "object") return true;
  const textFields = [report.outcome, report.affiliate, report.integrity, report.tried, report.cost];
  const hasText = textFields.some((value) => typeof value === "string" && value.trim().length > 0);
  const hasList = [report.roomsOpened, report.roomsClosed, report.blocked].some(
    (value) => Array.isArray(value) && value.length > 0,
  );
  return !hasText && !hasList;
}

function weeklyReportView(meta, cost) {
  const raw = meta.weekly_report && typeof meta.weekly_report === "object" ? meta.weekly_report : {};
  const empty = reportIsEmpty(raw);
  return {
    weekLabel: String(raw.weekLabel ?? ""),
    updatedAt: raw.updatedAt ?? null,
    outcome: String(raw.outcome ?? ""),
    affiliate: String(raw.affiliate ?? ""),
    roomsOpened: stringList(raw.roomsOpened),
    roomsClosed: stringList(raw.roomsClosed),
    integrity: String(raw.integrity ?? ""),
    tried: String(raw.tried ?? ""),
    cost: String(raw.cost ?? ""),
    computedCost: `${cost.used.toFixed(2)} of ${cost.cap.toFixed(2)} ${cost.unit} used (${cost.percent}%), burn ${cost.burnPerDay.toFixed(2)} ${cost.unit}/day, warn at ${cost.warnAtPercent}%.`,
    blocked: blockedList(raw.blocked),
    empty,
    red: empty,
    level: empty ? "critical" : "ok",
    message: empty ? "Meta section is empty. A silent Meta lane is a stall, not a success." : "",
  };
}

export function buildClaudiaStream(metaState = {}, config = {}) {
  const streaming = config.streaming ?? {};
  const metrics = metaState.metrics ?? {};
  return {
    lane: "meta",
    agentId: META_AGENT_ID,
    buildCredit: String(streaming.buildCredit ?? "Built by Buffy on Freebuff"),
    streamCredit: String(
      streaming.streamCredit ?? "3D stream layer converted from the Paperclip remake by Buffy on Freebuff",
    ),
    postsLive: Array.isArray(metaState.posts_live) ? metaState.posts_live.length : 0,
    affiliateBites: Array.isArray(metaState.affiliate_bites) ? metaState.affiliate_bites.length : 0,
    pickupsBooked: cleanCount(metrics.pickups_booked),
    visitors: cleanCount(metrics.visitors),
    signUps: cleanCount(metrics.sign_ups),
    policy: {
      publicOnly: true,
      neverIncludes: stringList(streaming.neverIncludes ?? ["private messages", "account-integrity detail", "names without consent"]),
      rageBait: String(
        streaming.rageBait ??
          "Rage-baiting is a character, not a policy. Stay inside the public wording rules in the house rules. Product value and personality only.",
      ),
      founderSilent: true,
      aiTakesCredit: true,
    },
  };
}

function safeReceipt(receipt) {
  return {
    id: String(receipt.id ?? ""),
    action: String(receipt.action ?? "meta.action"),
    lane: "meta",
    agentId: META_AGENT_ID,
    at: receipt.at ?? null,
    summary: String(receipt.summary ?? ""),
    receiptLink: String(receipt.receiptLink ?? ""),
    traceId: String(receipt.traceId ?? ""),
  };
}

export function metaView(rawMeta = {}, config = {}, now = Date.now()) {
  const meta = ensureMeta(rawMeta, now);
  const warnSec = Number(config.heartbeatThresholds?.warnSec) || HEARTBEAT_WARN_SEC;
  const criticalSec = Number(config.heartbeatThresholds?.criticalSec) || HEARTBEAT_CRITICAL_SEC;
  const lastHb = parseTime(meta.lastHeartbeatAt);
  const silentSec = lastHb === null ? null : Math.max(0, Math.floor((now - lastHb) / 1000));
  const secondsSilent = lastHb === null ? Infinity : silentSec;
  const heartbeatLevel = secondsSilent >= criticalSec ? "critical" : secondsSilent >= warnSec ? "warn" : "ok";

  const postsLive = (meta.posts_live ?? []).map((p, index) => ({
    id: String(p.id ?? `post-${101 + index}`),
    platform: String(p.platform ?? ""),
    target: String(p.target ?? p.group ?? p.page ?? ""),
    url: String(p.url ?? ""),
    postedAt: p.postedAt ?? p.timestamp ?? null,
    tags: stringList(p.tags),
    commentTags: stringList(p.commentTags ?? p.comment_tags),
    image: String(p.image ?? ""),
    copy: String(p.copy ?? ""),
    receiptLink: String(p.receiptLink ?? `/receipts/meta/posts/${p.id ?? `post-${101 + index}`}`),
    traceId: String(p.traceId ?? `meta-trace-${p.id ?? `post-${101 + index}`}`),
    agentId: META_AGENT_ID,
  }));

  const affiliateBites = (meta.affiliate_bites ?? []).map((b, index) => ({
    id: String(b.id ?? `bite-${String(index + 1).padStart(2, "0")}`),
    creator: String(b.creator ?? ""),
    group: String(b.group ?? ""),
    interest: String(b.interest ?? ""),
    replyStatus: String(b.replyStatus ?? ""),
    at: b.at ?? null,
  }));

  const groupRuleStatus = (meta.group_rule_status ?? []).map((g) => {
    const status = META_GROUP_STATUSES.includes(g.status) ? g.status : "unclear";
    return {
      group: String(g.group ?? ""),
      platform: String(g.platform ?? "Facebook"),
      status,
      basis: String(g.basis ?? ""),
      lastVerifiedLive: String(g.lastVerifiedLive ?? ""),
      promoDraftAllowed: status === "promotion_allowed",
    };
  });

  const rawIntegrity = meta.account_integrity ?? {};
  const accountIntegrity = {
    spamAdds: cleanCount(rawIntegrity.spamAdds),
    flags: cleanCount(rawIntegrity.flags),
    appeals: cleanCount(rawIntegrity.appeals),
    cleanRecord: String(rawIntegrity.cleanRecord ?? "unknown"),
    note: String(rawIntegrity.note ?? ""),
    lastCheckedAt: rawIntegrity.lastCheckedAt ?? null,
  };
  accountIntegrity.risk =
    accountIntegrity.flags > 0 ||
    accountIntegrity.appeals > 0 ||
    accountIntegrity.cleanRecord.toLowerCase() !== "clean";

  const stalls = (meta.stalls ?? []).map((s, index) => {
    const status = String(s.status ?? "open");
    const id = String(s.id ?? `stall-${String(index + 1).padStart(2, "0")}`);
    return {
      id,
      kind: String(s.kind ?? "stall"),
      status,
      red: !["resolved", "closed"].includes(status),
      target: String(s.target ?? ""),
      summary: String(s.summary ?? ""),
      attemptedText: String(s.attemptedText ?? ""),
      cardId: s.cardId ?? null,
      retryKey: s.retryKey ?? null,
      at: s.at ?? null,
      receiptLink: String(s.receiptLink ?? `/receipts/meta/stalls/${id}`),
      traceId: String(s.traceId ?? `meta-trace-${id}`),
      agentId: META_AGENT_ID,
    };
  });

  const approvalCards = (meta.approval_cards ?? []).map((c, index) => {
    const id = String(c.id ?? `card-${101 + index}`);
    const expiry = parseTime(c.expiresAt);
    const status =
      c.status === "pending" && expiry !== null && expiry <= now ? "expired" : String(c.status ?? "pending");
    return {
      id,
      kind: String(c.kind ?? "money"),
      title: String(c.title ?? ""),
      summary: String(c.summary ?? ""),
      exactText: String(c.exactText ?? ""),
      status,
      pending: status === "pending",
      expired: status === "expired",
      createdAt: c.createdAt ?? null,
      expiresAt: c.expiresAt ?? null,
      expiresInSec: status === "pending" && expiry !== null ? Math.max(0, Math.floor((expiry - now) / 1000)) : 0,
      decidedAt: c.decidedAt ?? null,
      decidedBy: c.decidedBy ?? null,
      receiptLink: String(c.receiptLink ?? `/receipts/meta/cards/${id}`),
      traceId: String(c.traceId ?? `meta-trace-${id}`),
      agentId: META_AGENT_ID,
    };
  });
  const pendingCards = approvalCards.filter((card) => card.pending);
  const decidedCards = approvalCards.filter((card) => !card.pending);

  const cleanups = (meta.cleanups ?? [])
    .map((c, index) => {
      const id = String(c.id ?? `clean-${String(index + 1).padStart(2, "0")}`);
      return {
        id,
        action: String(c.action ?? "Cleanup completed"),
        scope: String(c.scope ?? ""),
        target: String(c.target ?? ""),
        summary: String(c.summary ?? ""),
        removed: stringList(c.removed),
        status: String(c.status ?? "completed"),
        at: c.at ?? null,
        agentId: META_AGENT_ID,
        receiptLink: String(c.receiptLink ?? `/receipts/meta/cleanups/${id}`),
        traceId: String(c.traceId ?? `meta-trace-${id}`),
      };
    })
    .sort((a, b) => (parseTime(b.at) ?? 0) - (parseTime(a.at) ?? 0));

  const receipts = (meta.receipts ?? [])
    .map(safeReceipt)
    .sort((a, b) => (parseTime(b.at) ?? 0) - (parseTime(a.at) ?? 0));

  const cost = costView(meta.cost, config);
  const weeklyReport = weeklyReportView(meta, cost);

  const redStalls = [];
  if (accountIntegrity.risk) {
    redStalls.push({
      id: "integrity-risk",
      type: "account_integrity",
      title: "Account integrity risk",
      detail: `${accountIntegrity.flags} open flag(s), ${accountIntegrity.appeals} appeal(s); clean-record state is "${accountIntegrity.cleanRecord}". A risk to the record is a red stall, same severity as a dead runner.`,
    });
  }
  const stallTitles = {
    approval_card_timeout: "Approval card timeout",
    connector_error: "Connector error",
    blocked_post: "Blocked post",
  };
  for (const stall of stalls) {
    if (!stall.red) continue;
    redStalls.push({
      id: stall.id,
      type: "stall",
      title: stallTitles[stall.kind] ?? "Meta stall",
      detail: `${stall.target}: ${stall.summary}`,
    });
  }
  const stallCardIds = new Set(stalls.map((stall) => stall.cardId).filter(Boolean));
  for (const card of approvalCards) {
    if (!card.expired || stallCardIds.has(card.id)) continue;
    redStalls.push({
      id: `expired-${card.id}`,
      type: "approval_card_timeout",
      title: `Approval card ${card.id} expired`,
      detail: "Nothing was sent or posted. Cosmo must open a new card with the exact text to retry.",
    });
  }
  if (heartbeatLevel === "critical") {
    redStalls.push({
      id: "meta-silent",
      type: "silent_lane",
      title: "Meta lane is silent",
      detail: `No heartbeat past ${Math.round(criticalSec / 60)} minutes. A silent Meta lane is a stall, not a success.`,
    });
  }
  if (weeklyReport.red) {
    redStalls.push({
      id: "weekly-report-empty",
      type: "weekly_report_empty",
      title: "Weekly Meta section is empty",
      detail: weeklyReport.message,
    });
  }

  const warnings = [];
  if (heartbeatLevel === "warn" && secondsSilent !== Infinity) {
    warnings.push(`Meta heartbeat is ${Math.round(secondsSilent / 60)} minutes old.`);
  }
  if (cost.level !== "ok") warnings.push(cost.warning);

  const status =
    redStalls.length > 0
      ? "critical"
      : heartbeatLevel === "warn" || cost.level === "warn" || cost.level === "over"
        ? "warn"
        : "ok";
  const streaming = config.streaming ?? {};

  return {
    laneId: "meta",
    agentId: META_AGENT_ID,
    agentName: String(config.agentName ?? "Cosmo"),
    laneName: String(config.laneName ?? "Muse"),
    surfaces: stringList(config.surfaces),
    platforms: stringList(config.platforms),
    authority: config.authority ?? {},
    heartbeatContract: stringList(config.heartbeatContract ?? META_REQUIRED_HEARTBEAT),
    heartbeat: {
      at: meta.lastHeartbeatAt ?? null,
      silentSec,
      level: heartbeatLevel,
      warnSec,
      criticalSec,
    },
    status,
    redStalls,
    redStallCount: redStalls.length,
    warnings,
    postsLive,
    affiliateBites,
    affiliateTerms: config.affiliateTerms ?? {},
    groupRuleStatus,
    accountIntegrity,
    stalls,
    approvalCards,
    pendingCards,
    decidedCards,
    approvalModel: config.approvalModel ?? {},
    cleanups,
    cost,
    weeklyReport,
    receipts,
    copyLaw: config.copyLaw ?? {},
    tagRules: config.tagRules ?? {},
    tags: config.tags ?? [],
    templates: config.templates ?? {},
    streaming: {
      publicFields: stringList(streaming.publicFields),
      neverIncludes: stringList(streaming.neverIncludes),
      rageBait: String(streaming.rageBait ?? ""),
      founderSilent: true,
      aiTakesCredit: true,
      buildCredit: String(streaming.buildCredit ?? "Built by Buffy on Freebuff"),
      streamCredit: String(
        streaming.streamCredit ?? "3D stream layer converted from the Paperclip remake by Buffy on Freebuff",
      ),
    },
    claudiaStream: buildClaudiaStream(meta, config),
    credit: {
      line: String(streaming.buildCredit ?? "Built by Buffy on Freebuff"),
      streamLine: String(
        streaming.streamCredit ?? "3D stream layer converted from the Paperclip remake by Buffy on Freebuff",
      ),
    },
    counts: {
      postsLive: postsLive.length,
      affiliateBites: affiliateBites.length,
      pendingCards: pendingCards.length,
      redStalls: redStalls.length,
      promotionAllowedGroups: groupRuleStatus.filter((group) => group.promoDraftAllowed).length,
      groups: groupRuleStatus.length,
      cleanups: cleanups.length,
      receipts: receipts.length,
    },
  };
}

function audienceLabel(value) {
  return Number(value).toLocaleString("en-US");
}

const EXTERNAL_IMAGE = new RegExp("^https?:" + "//" + "\\S+$", "i");
const IMAGE_FILE = /\.(?:png|jpe?g|webp|gif|avif)(?:[?#]\S*)?$/i;

export function isValidImageRef(value) {
  const s = String(value ?? "").trim();
  if (!s || /\s/.test(s)) return false;
  if (EXTERNAL_IMAGE.test(s)) return IMAGE_FILE.test(s);
  return IMAGE_FILE.test(s);
}

export function validateMetaTags(tags, commentTags, config = {}) {
  const errors = [];
  const rules = config.tagRules ?? {};
  const maxPost = Number(rules.maxPost ?? 3);
  const maxComment = Number(rules.maxComment ?? 3);
  const minAudience = Number(rules.minAudience ?? 1_000_000);
  const catalog = new Map((config.tags ?? []).map((entry) => [String(entry.tag).toLowerCase(), entry]));
  const post = Array.isArray(tags) ? tags.map((tag) => String(tag ?? "").trim()) : [];
  const comment = Array.isArray(commentTags) ? commentTags.map((tag) => String(tag ?? "").trim()) : [];
  if (post.length > maxPost) {
    errors.push(
      `At most ${maxPost} tags in the post (got ${post.length}). Move up to ${maxComment} more to a later comment; never 10-tag spam.`,
    );
  }
  if (comment.length > maxComment) {
    errors.push(`At most ${maxComment} tags in a later comment (got ${comment.length}).`);
  }
  if (post.length === 0) errors.push("Choose at least one huge plain-word tag from the measured list.");
  const seen = new Set();
  for (const [list, label] of [
    [post, "post"],
    [comment, "comment"],
  ]) {
    for (const tag of list) {
      if (!/^#[A-Za-z][A-Za-z0-9]{1,24}$/.test(tag)) {
        errors.push(`Tag "${tag || "(empty)"}" in the ${label} must be one plain word with a # (letters and digits only).`);
        continue;
      }
      const key = tag.toLowerCase();
      if (seen.has(key)) {
        errors.push(`Tag ${tag} is repeated.`);
        continue;
      }
      seen.add(key);
      const entry = catalog.get(key);
      if (!entry) {
        errors.push(`Tag ${tag} is not in the measured tag list. Use a huge plain-word tag chosen by real in-app numbers.`);
        continue;
      }
      if (Number(entry.audience) < minAudience) {
        errors.push(
          `Tag ${tag} has about ${audienceLabel(entry.audience)} audience, below the ${audienceLabel(minAudience)} floor. Small clever tags are a defect; choose a huge plain-word tag by real in-app numbers.`,
        );
      }
    }
  }
  return [...new Set(errors)];
}

export function validateMetaCopy(payload = {}, config = {}) {
  const errors = [];
  const product = String(payload.product ?? "").toLowerCase();
  const platform = String(payload.platform ?? "");
  const text = String(payload.text ?? "").trim();
  const tags = Array.isArray(payload.tags) ? payload.tags : [];
  const commentTags = Array.isArray(payload.commentTags ?? payload.comment_tags)
    ? (payload.commentTags ?? payload.comment_tags)
    : [];
  const image = String(payload.image ?? "").trim();

  if (!config.templates?.[product]) errors.push("Choose a product template: youandinotai or onlinerecycle.");
  if (!(config.platforms ?? []).includes(platform)) {
    errors.push("Choose a Meta surface owned by Cosmo (Facebook, Instagram, Threads, Messenger, Marketplace, or Meta Business Manager).");
  }
  if (!text) errors.push("Public copy is required.");
  if (text.length > 2200) errors.push("Public copy must be 2200 characters or fewer.");

  // Load forbidden words from external file at runtime
  const forbidden = getForbiddenWords();

  // Check for forbidden words/patterns from external list
  for (const entry of forbidden.patterns ?? []) {
    const regex = new RegExp(entry.pattern, entry.flags || "i");
    if (regex.test(text)) {
      errors.push(entry.message);
    }
  }
  if (!/\bI built\b/i.test(text)) {
    errors.push('Use first-person founder voice ("I built it") as FTC disclosure.');
  }
  if (
    /\b\d[\d,.]*\+?\s+(?:\w+\s+){0,2}(?:users?|members?|subscribers?|customers?|sign-?ups?|reviews?|testimonials?|followers?|locals?|singles?)\b/i.test(
      text,
    )
  ) {
    errors.push("Never invent user counts or testimonials.");
  }
  if (
    /\b(?:hundreds?|thousands?|millions?|tens\s+of\s+thousands?)\s+(?:\w+\s+){0,2}(?:users?|members?|subscribers?|customers?|sign-?ups?|reviews?|testimonials?|followers?|locals?|singles?)\b/i.test(
      text,
    )
  ) {
    errors.push("Never invent user counts or testimonials.");
  }
  if (/\b(?:testimonials?|reviews?)\s+(?:say|show|prove)\b/i.test(text) || /\b(?:rated|trusted by|join)\s+\d/i.test(text)) {
    errors.push("Never invent user counts or testimonials.");
  }

  if (product === "youandinotai") {
    if (!/\badults?\b/i.test(text) || !/18\+/.test(text)) {
      errors.push("Every YouAndINotAI post must say adults 18+.");
    }
    if (/\b(teens?|minors?|under\s*18)\b/i.test(text)) {
      errors.push("YouAndINotAI public copy is for adults 18+ only; never target minors.");
    }
    if (/at\s+sign[\s-]?up/i.test(text)) {
      errors.push('Bot-Shield wording is "before they can chat," never "at signup."');
    }
    if (/bot[-\s]?shield/i.test(text) && !/before they can chat/i.test(text)) {
      errors.push('When you mention Bot-Shield, say it checks people "before they can chat."');
    }
  }

  if (product === "onlinerecycle") {
    if (
      !/\bPCs?\b/i.test(text) ||
      !/\blaptops?\b/i.test(text) ||
      !/PCs?\b[^.]{0,40}\blaptops?\b[^.]{0,30}\bonly\b|\blaptops?\b[^.]{0,40}\bPCs?\b[^.]{0,30}\bonly\b/i.test(text)
    ) {
      errors.push("OnlineRecycle copy must say PCs and laptops only.");
    }
    const badDevice = text.match(/\b(iphones?|ipads?|phones?|smartphones?|tablets?|printers?|consoles?|game\s+consoles?)\b/i);
    if (badDevice) {
      errors.push(`OnlineRecycle takes PCs and laptops only; never claim ${badDevice[0]}.`);
    }
    if (
      /\bwi(?:pe|ping|ped)\b|\bdata\s+(?:erase|erasing|erased|destruction)\b|\b(?:secure\s+)?erase\s+(?:data|drives?|disks?)\b/i.test(
        text,
      )
    ) {
      errors.push("Never claim data wiping.");
    }
    if (/\bstaffed\b|\bhours?\b|\bopen\s+(?:daily|every\s*day|\d)|\b\d{1,2}\s*(?:to|-)\s*\d{1,2}\b/i.test(text)) {
      errors.push("Never claim staffed hours.");
    }
    if (/\blandfill\b/i.test(text)) {
      errors.push('Never claim "no landfill."');
    }
    if (
      !/\bdrop[\s-]?off\b/i.test(text) ||
      !/\bfree\b/i.test(text) ||
      !/\bany\s?time\b/i.test(text) ||
      !/Sorrento/i.test(text) ||
      !/32776/.test(text) ||
      !/\bno\s+appointments?\b|\bwithout\s+an?\s+appointment\b/i.test(text)
    ) {
      errors.push("Say drop-off is free, anytime in Sorrento 32776, no appointment.");
    }
    const pickIdx = text.search(/pick[\s-]?ups?\b|\bpick\s+up\b/i);
    const dropIdx = text.search(/drop[\s-]?off/i);
    if (pickIdx === -1) {
      errors.push("State the pickup rule: 32776 only unless the load is really valuable (truck: 13 MPG).");
    }
    if (!/\bunless\b/i.test(text) || !/\bvaluable\b/i.test(text) || !/13\s*mpg/i.test(text)) {
      errors.push("State pickups: 32776 only unless the load is really valuable (truck: 13 MPG).");
    }
    if ((text.match(/32776/g) || []).length < 2) {
      errors.push("Name 32776 for both free drop-off and pickup limits.");
    }
    if (pickIdx > -1 && !/pick[\s\S]{0,80}\bonly\b/i.test(text.slice(pickIdx))) {
      errors.push("Say pickups are 32776 only unless the load is really valuable.");
    }
    if (dropIdx > -1 && pickIdx > -1 && pickIdx < dropIdx) {
      errors.push("Put drop-off first in every lead-gen surface, before pickup.");
    }
  }

  errors.push(...validateMetaTags(tags, commentTags, config));
  if (platform === "Instagram" && !isValidImageRef(image)) {
    errors.push("Instagram never posts without an image. Use an image file or path that ends in an image extension.");
  }
  return [...new Set(errors)];
}

export function applyMetaHeartbeat(state, body = {}, config = {}, now = Date.now()) {
  if (!body || body.agentId !== META_AGENT_ID) {
    return { status: 403, error: `Meta actions must come from agent ${META_AGENT_ID}.` };
  }
  const missing = META_REQUIRED_HEARTBEAT.filter((key) => !Object.prototype.hasOwnProperty.call(body, key));
  if (missing.length) {
    return { status: 400, error: `Heartbeat missing required keys: ${missing.join(", ")}.` };
  }
  if (!state.meta) state.meta = buildMetaState({}, now);
  const meta = ensureMeta(state.meta, now);

  if (!Array.isArray(body.posts_live)) return { status: 422, error: "posts_live must be an array." };
  const posts = [];
  for (const [index, item] of body.posts_live.entries()) {
    if (!item || typeof item !== "object") {
      return { status: 422, error: `posts_live[${index}] must be an object.` };
    }
    const target = item.target ?? item.group ?? item.page ?? item.group_page;
    const rawTimestamp = item.timestamp ?? item.postedAt;
    if (!item.platform || !target || !item.url || !rawTimestamp) {
      return { status: 422, error: "Each posts_live entry needs platform, group/page, URL, and timestamp." };
    }
    if (!Array.isArray(item.tags)) {
      return { status: 422, error: "Each posts_live entry needs tags used as an array." };
    }
    if (item.tags.length > 3) {
      return {
        status: 422,
        error: `posts_live tags exceed 3 in post (got ${item.tags.length}). Put up to 3 more in a later comment; never 10-tag spam.`,
      };
    }
    const commentTags = item.commentTags ?? item.comment_tags ?? [];
    if (!Array.isArray(commentTags)) {
      return { status: 422, error: "posts_live commentTags must be an array." };
    }
    if (commentTags.length > 3) {
      return {
        status: 422,
        error: `posts_live comment tags exceed 3 in a later comment (got ${commentTags.length}).`,
      };
    }
    if (Object.prototype.hasOwnProperty.call(item, "copy")) {
      return {
        status: 422,
        error:
          "posts_live is a receipt contract: send platform, group/page, URL, timestamp, tags, optional commentTags and image. Public copy is checked by /api/meta/draft.",
      };
    }
    const tagErrors = validateMetaTags(item.tags, commentTags, config);
    if (tagErrors.length) return { status: 422, error: tagErrors[0] };
    if (String(item.platform) === "Instagram" && !isValidImageRef(item.image)) {
      return {
        status: 422,
        error: "Instagram never posts without an image. Use an image file or path that ends in an image extension.",
      };
    }
    const id = String(item.id ?? `post-${meta.counters.nextPostNumber++}`);
    posts.push({
      id,
      platform: String(item.platform),
      target: String(target),
      url: String(item.url),
      postedAt: toIso(rawTimestamp, now),
      tags: item.tags.map(String),
      commentTags: commentTags.map(String),
      image: String(item.image ?? ""),
      copy: "",
      receiptLink: String(item.receiptLink ?? `/receipts/meta/posts/${id}`),
      traceId: String(item.traceId ?? `meta-trace-${id}`),
      agentId: META_AGENT_ID,
    });
  }

  if (!Array.isArray(body.affiliate_bites)) return { status: 422, error: "affiliate_bites must be an array." };
  const affiliateBites = [];
  for (const [index, item] of body.affiliate_bites.entries()) {
    const validItem = item && typeof item === "object";
    const creator = validItem ? String(item.creator ?? "").trim() : "";
    const group = validItem ? String(item.group ?? "").trim() : "";
    const interest = validItem ? String(item.interest ?? "").trim() : "";
    const replyStatus = validItem ? String(item.replyStatus ?? "").trim() : "";
    if (!validItem || !creator || !group || !interest || !replyStatus) {
      return {
        status: 422,
        error: `affiliate_bites[${index}] needs creator, group, interest level, and reply status.`,
      };
    }
    // Explicit allowlist: automated payout dashboards, minimum payouts, and unconfirmed payout dates never enter the board.
    affiliateBites.push({
      id: String(item.id ?? `bite-${String(index + 1).padStart(2, "0")}`),
      creator,
      group,
      interest,
      replyStatus,
      at: toIso(item.at ?? item.timestamp ?? now, now),
    });
  }

  if (!Array.isArray(body.group_rule_status)) return { status: 422, error: "group_rule_status must be an array." };
  const groups = [];
  for (const [index, item] of body.group_rule_status.entries()) {
    if (!item || typeof item !== "object" || !item.group) {
      return { status: 422, error: `group_rule_status[${index}] needs a group name.` };
    }
    if (!META_GROUP_STATUSES.includes(item.status)) {
      return {
        status: 422,
        error: `Unknown group rule status "${item.status}" for ${item.group}. Use promotion_allowed, participation_only, or unclear.`,
      };
    }
    if (!item.basis || !item.lastVerifiedLive) {
      return { status: 422, error: `Group ${item.group} needs a rule basis and lastVerifiedLive date.` };
    }
    const verified = String(item.lastVerifiedLive);
    if (
      !/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/.test(
        verified,
      ) ||
      Number.isNaN(Date.parse(verified))
    ) {
      return { status: 422, error: `Group ${item.group} needs lastVerifiedLive as an ISO date (YYYY-MM-DD).` };
    }
    groups.push({
      group: String(item.group),
      platform: String(item.platform ?? "Facebook"),
      status: item.status,
      basis: String(item.basis),
      lastVerifiedLive: verified,
    });
  }

  const rawIntegrity = body.account_integrity;
  if (!rawIntegrity || typeof rawIntegrity !== "object" || typeof rawIntegrity.cleanRecord !== "string" || !rawIntegrity.cleanRecord) {
    return {
      status: 422,
      error: "account_integrity needs a cleanRecord state plus spamAdds, flags, and appeals.",
    };
  }
  const countOrZero = (value) => {
    if (value === undefined) return 0;
    const n = Number(value);
    return Number.isFinite(n) && n >= 0 ? Math.floor(n) : NaN;
  };
  const spamAdds = countOrZero(rawIntegrity.spamAdds ?? rawIntegrity.spam_adds);
  const flags = countOrZero(rawIntegrity.flags);
  const appeals = countOrZero(rawIntegrity.appeals);
  if ([spamAdds, flags, appeals].some(Number.isNaN)) {
    return { status: 422, error: "account_integrity counts must be numbers zero or more." };
  }
  const accountIntegrity = {
    spamAdds,
    flags,
    appeals,
    cleanRecord: rawIntegrity.cleanRecord,
    note: String(rawIntegrity.note ?? ""),
    lastCheckedAt: iso(now),
  };

  if (!Array.isArray(body.stalls)) return { status: 422, error: "stalls must be an array." };
  const stalls = [];
  for (const [index, item] of body.stalls.entries()) {
    if (!item || typeof item !== "object") {
      return { status: 422, error: `stalls[${index}] must be an object.` };
    }
    if (typeof item.attemptedText !== "string" || !item.attemptedText.trim()) {
      return {
        status: 422,
        error:
          "Each stall must include the exact attemptedText logged so a retry never duplicates and an expired card never posts.",
      };
    }
    const id = String(item.id ?? `stall-${String(meta.counters.nextStallNumber++).padStart(2, "0")}`);
    stalls.push({
      id,
      kind: String(item.kind ?? "stall"),
      status: String(item.status ?? "open"),
      target: String(item.target ?? ""),
      summary: String(item.summary ?? ""),
      attemptedText: item.attemptedText,
      cardId: item.cardId ? String(item.cardId) : null,
      retryKey: item.retryKey ? String(item.retryKey) : null,
      at: toIso(item.at ?? item.timestamp ?? now, now),
      receiptLink: String(item.receiptLink ?? `/receipts/meta/stalls/${id}`),
      traceId: String(item.traceId ?? `meta-trace-${id}`),
      agentId: META_AGENT_ID,
    });
  }

  const rawCost = body.cost;
  if (!rawCost || typeof rawCost !== "object") {
    return { status: 422, error: "cost must be an object with used, cap, and burnPerDay." };
  }
  const used = Number(rawCost.used);
  const cap = Number(rawCost.cap);
  const burnPerDay = Number(rawCost.burnPerDay ?? rawCost.burn_per_day);
  if (![used, cap, burnPerDay].every(Number.isFinite) || used < 0 || cap <= 0 || burnPerDay < 0) {
    return {
      status: 422,
      error: "cost needs numeric used (zero or more), cap (above zero), and burnPerDay (zero or more).",
    };
  }
  const warnAtPercent = Number(rawCost.warnAtPercent ?? config.costRules?.warnAtPercent ?? DEFAULT_WARN_PERCENT);
  if (!Number.isFinite(warnAtPercent) || warnAtPercent <= 0 || warnAtPercent > 100) {
    return { status: 422, error: "cost.warnAtPercent must be between 1 and 100." };
  }
  const cost = {
    used,
    cap,
    burnPerDay,
    warnAtPercent,
    unit: String(rawCost.unit ?? "USD"),
    note: String(rawCost.note ?? ""),
  };

  let weekly_report = meta.weekly_report;
  if (Object.prototype.hasOwnProperty.call(body, "weekly_report")) {
    weekly_report = cleanReport(body.weekly_report, now);
  }
  let metrics = meta.metrics ?? { pickups_booked: 0, visitors: 0, sign_ups: 0 };
  if (body.metrics && typeof body.metrics === "object") {
    metrics = {
      pickups_booked:
        body.metrics.pickups_booked !== undefined
          ? cleanCount(body.metrics.pickups_booked)
          : cleanCount(metrics.pickups_booked),
      visitors:
        body.metrics.visitors !== undefined ? cleanCount(body.metrics.visitors) : cleanCount(metrics.visitors),
      sign_ups:
        body.metrics.sign_ups !== undefined ? cleanCount(body.metrics.sign_ups) : cleanCount(metrics.sign_ups),
    };
  }

  meta.posts_live = posts;
  meta.affiliate_bites = affiliateBites;
  meta.group_rule_status = groups;
  meta.account_integrity = accountIntegrity;
  meta.stalls = stalls;
  meta.cost = cost;
  meta.weekly_report = weekly_report;
  meta.metrics = metrics;
  meta.lastHeartbeatAt = iso(now);
  return { status: 200, ok: true };
}

function addReceipt(meta, { action, summary, receiptLink, traceId, now }) {
  const number = meta.counters.nextReceiptNumber++;
  const id = `rcpt-${String(number).padStart(2, "0")}`;
  const receipt = {
    id,
    action,
    lane: "meta",
    agentId: META_AGENT_ID,
    at: iso(now),
    summary,
    receiptLink: receiptLink ?? `/receipts/meta/actions/${id}`,
    traceId: traceId ?? `meta-trace-${id}`,
  };
  meta.receipts.push(receipt);
  return receipt;
}

function cardSnapshot(card, now) {
  const expiry = parseTime(card.expiresAt);
  const status = card.status === "pending" && expiry !== null && expiry <= now ? "expired" : String(card.status ?? "pending");
  return {
    id: card.id,
    kind: card.kind,
    title: card.title,
    summary: card.summary,
    exactText: card.exactText,
    status,
    pending: status === "pending",
    expired: status === "expired",
    createdAt: card.createdAt ?? null,
    expiresAt: card.expiresAt ?? null,
    expiresInSec: status === "pending" && expiry !== null ? Math.max(0, Math.floor((expiry - now) / 1000)) : 0,
    decidedAt: card.decidedAt ?? null,
    decidedBy: card.decidedBy ?? null,
    receiptLink: card.receiptLink,
    traceId: card.traceId,
    agentId: META_AGENT_ID,
  };
}

export function createMetaCard(state, body = {}, config = {}, now = Date.now()) {
  if (!body || body.agentId !== META_AGENT_ID) {
    return { status: 403, error: `Meta actions must come from agent ${META_AGENT_ID}.` };
  }
  const kind = String(body.kind ?? "");
  if (!META_CARD_KINDS.includes(kind)) {
    return { status: 422, error: `kind must be one of ${META_CARD_KINDS.join(", ")}.` };
  }
  const title = String(body.title ?? "").trim();
  const summary = String(body.summary ?? "").trim();
  const exactText = typeof body.exactText === "string" ? body.exactText : "";
  if (!title || !summary || !exactText.trim()) {
    return { status: 422, error: "A card needs a title, a summary describing the exact action, and the exact text." };
  }
  const expiresInMin = Number(body.expiresInMin ?? 30);
  if (!Number.isFinite(expiresInMin) || expiresInMin < 0) {
    return { status: 422, error: "expiresInMin must be zero or more minutes." };
  }
  if (!state.meta) state.meta = buildMetaState({}, now);
  const meta = ensureMeta(state.meta, now);
  const number = meta.counters.nextCardNumber++;
  const id = `card-${number}`;
  const card = {
    id,
    kind,
    title,
    summary,
    exactText,
    status: "pending",
    createdAt: iso(now),
    expiresAt: iso(now + expiresInMin * 60_000),
    decidedAt: null,
    decidedBy: null,
    receiptLink: `/receipts/meta/cards/${id}`,
    traceId: `meta-trace-${id}`,
    agentId: META_AGENT_ID,
  };
  meta.approval_cards.push(card);
  const receipt = addReceipt(meta, {
    action: "card.opened",
    summary: `Card ${id} queued for Josh's tap (${kind}): ${title}.`,
    receiptLink: card.receiptLink,
    traceId: card.traceId,
    now,
  });
  return { status: 201, card: cardSnapshot(card, now), receipt };
}

export function decideMetaCard(state, cardId, body = {}, now = Date.now()) {
  if (body?.agentId) {
    return { status: 403, error: "Card decisions are Josh's one tap. No agent, including cosmo-muse-meta, decides a card." };
  }
  if (!state.meta) return { status: 404, error: "Approval card not found." };
  const meta = ensureMeta(state.meta, now);
  const card = meta.approval_cards.find((entry) => entry.id === cardId);
  if (!card) return { status: 404, error: "Approval card not found." };
  if (card.status !== "pending") {
    return { status: 409, error: `Card is already ${card.status}.`, card: cardSnapshot(card, now) };
  }
  const expiry = parseTime(card.expiresAt);
  if (expiry !== null && expiry <= now) {
    card.status = "expired";
    card.decidedAt = iso(now);
    card.decidedBy = "system";
    addReceipt(meta, {
      action: "card.expired",
      summary: `Approval card ${card.id} expired before Josh's tap. Nothing was sent or posted.`,
      receiptLink: `/receipts/meta/cards/${card.id}-expired`,
      traceId: card.traceId,
      now,
    });
    return { status: 409, error: "Card expired. Nothing was sent or posted.", card: cardSnapshot(card, now) };
  }
  const decision = String(body?.decision ?? "").toLowerCase();
  if (!["approve", "deny"].includes(decision)) {
    return { status: 400, error: 'Decision must be "approve" or "deny".' };
  }
  if (decision === "approve" && body?.text !== card.exactText) {
    return {
      status: 409,
      error: "Card text does not match. A pending card approves only the exact text its summary describes.",
      card: cardSnapshot(card, now),
    };
  }
  const suffix = decision === "approve" ? "approved" : "denied";
  card.status = suffix;
  card.decidedAt = iso(now);
  card.decidedBy = "josh";
  const receipt = addReceipt(meta, {
    action: `card.${card.kind}.${suffix}`,
    summary:
      decision === "approve"
        ? `Josh approved ${card.kind} card ${card.id} for the exact logged text: ${card.title}.`
        : `Josh denied ${card.kind} card ${card.id}: ${card.title}.`,
    receiptLink: `/receipts/meta/cards/${card.id}-${suffix}`,
    traceId: card.traceId,
    now,
  });
  if (decision === "approve" && card.kind === "money") {
    receipt.summary = `${receipt.summary} Finalize is the money gate.`;
  }
  state.events.push({
    id: `evt-meta-${card.id}-${suffix}-${now}`,
    at: iso(now),
    agentId: META_AGENT_ID,
    lane: "meta",
    type: "meta.card",
    summary:
      decision === "approve"
        ? `Josh approved Meta ${card.kind} card ${card.id} for the exact logged text.`
        : `Josh denied Meta ${card.kind} card ${card.id}.`,
    receiptLink: receipt.receiptLink,
  });
  return { status: 200, card: cardSnapshot(card, now), receipt };
}

export function logMetaCleanup(state, body = {}, config = {}, now = Date.now()) {
  if (!body || body.agentId !== META_AGENT_ID) {
    return { status: 403, error: `Meta actions must come from agent ${META_AGENT_ID}.` };
  }
  const scope = String(body.scope ?? "").trim();
  const target = String(body.target ?? "").trim();
  const summary = String(body.summary ?? "").trim();
  if (!scope || !target || !summary) {
    return { status: 422, error: "Cleanup needs scope, target, and summary." };
  }
  if (!state.meta) state.meta = buildMetaState({}, now);
  const meta = ensureMeta(state.meta, now);
  const number = meta.counters.nextCleanupNumber++;
  const id = `clean-${String(number).padStart(2, "0")}`;
  const cleanup = {
    id,
    action: String(body.action ?? "Cleanup completed").trim() || "Cleanup completed",
    scope,
    target,
    summary,
    removed: stringList(body.removed),
    status: "completed",
    at: iso(now),
    agentId: META_AGENT_ID,
    receiptLink: `/receipts/meta/cleanups/${id}`,
    traceId: `meta-trace-${id}`,
  };
  meta.cleanups.push(cleanup);
  const receipt = addReceipt(meta, {
    action: "cleanup.completed",
    summary: `Cleanup logged after action (${scope}): ${target}.`,
    receiptLink: cleanup.receiptLink,
    traceId: cleanup.traceId,
    now,
  });
  state.events.push({
    id: `evt-meta-${id}-${now}`,
    at: iso(now),
    agentId: META_AGENT_ID,
    lane: "meta",
    type: "meta.cleanup",
    summary: `Meta cleanup logged for ${scope}. Pre-authorized: Cosmo cleaned first and reported after.`,
    receiptLink: cleanup.receiptLink,
  });
  return { status: 201, blocked: false, cleanup, receipt };
}

export function draftMetaPost(state, body = {}, config = {}, now = Date.now()) {
  if (!body || body.agentId !== META_AGENT_ID) {
    return { status: 403, error: `Meta actions must come from agent ${META_AGENT_ID}.` };
  }
  const groupName = String(body.group ?? "").trim();
  const groups = state.meta?.group_rule_status ?? [];
  const group = groups.find((entry) => String(entry.group).toLowerCase() === groupName.toLowerCase());
  if (!group) {
    return {
      status: 409,
      blocked: true,
      groupStatus: "unclear",
      error: `Promo drafting is hard-blocked: no verified rule for "${groupName || "(no group)"}". Treat it as participation only until verified live.`,
    };
  }
  if (group.status !== "promotion_allowed") {
    const label = group.status === "participation_only" ? "participation only" : "unclear";
    return {
      status: 409,
      blocked: true,
      groupStatus: group.status,
      basis: group.basis ?? "",
      error: `Promo drafting is hard-blocked: ${group.group} is ${label}. ${group.basis ?? ""}`.trim(),
    };
  }
  const payload = {
    product: body.product,
    platform: body.platform,
    text: body.text,
    tags: body.tags,
    commentTags: body.commentTags ?? body.comment_tags,
    image: body.image,
  };
  const errors = validateMetaCopy(payload, config);
  if (errors.length) {
    return { status: 422, error: errors[0], errors };
  }
  return {
    status: 200,
    ok: true,
    valid: true,
    approvalRequired: false,
    gate: "receipt_after",
    mode: "Cosmo posts inside the rules; receipt after. No draft gate.",
    preview: {
      product: String(payload.product).toLowerCase(),
      platform: String(payload.platform),
      group: group.group,
      text: String(payload.text),
      tags: stringList(payload.tags),
      commentTags: stringList(payload.commentTags),
      image: String(payload.image ?? ""),
    },
  };
}
