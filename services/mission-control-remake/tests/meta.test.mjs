import test from "node:test";
import assert from "node:assert/strict";
import { getJson, sendJson, startServer, loadConfig } from "./helpers.mjs";
import { validateMetaCopy, metaView, buildMetaState } from "../server/meta.mjs";

const config = loadConfig();
const cfg = config.meta;
const seed = config.seed;
const TAP = { "X-MC-Tap": "josh" };

function youAndI(overrides = {}) {
  const template = cfg.templates.youandinotai;
  return {
    agentId: "cosmo-muse-meta",
    product: "youandinotai",
    platform: template.platform,
    group: "Orlando Creators",
    text: template.text,
    tags: [...template.tags],
    commentTags: [...template.commentTags],
    image: template.image,
    ...overrides,
  };
}

function onlineRecycle(overrides = {}) {
  const template = cfg.templates.onlinerecycle;
  return {
    agentId: "cosmo-muse-meta",
    product: "onlinerecycle",
    platform: template.platform,
    group: "OnlineRecycle Leads",
    text: template.text,
    tags: [...template.tags],
    commentTags: [],
    image: template.image,
    ...overrides,
  };
}

function heartbeat(overrides = {}) {
  return {
    agentId: "cosmo-muse-meta",
    posts_live: [
      {
        platform: "Facebook",
        group: "Orlando Creators",
        url: "/receipts/meta/posts/post-201",
        timestamp: "2026-12-22T11:00:00.000Z",
        tags: ["#DC", "#dating"],
        commentTags: ["#blonde"],
      },
    ],
    affiliate_bites: [
      {
        creator: "creator-test",
        group: "Orlando Creators",
        interest: "high",
        replyStatus: "replied",
        automatedDashboard: true,
        minimumPayout: 50,
        payoutDate: "2027-01-01",
      },
    ],
    group_rule_status: [
      {
        group: "Orlando Creators",
        platform: "Facebook",
        status: "promotion_allowed",
        basis: "Admin-approved vendor post",
        lastVerifiedLive: "2026-12-22",
      },
      {
        group: "Sorrento Neighbors",
        platform: "Facebook",
        status: "participation_only",
        basis: "Rule 4 bans promotion",
        lastVerifiedLive: "2026-12-22",
      },
      {
        group: "Treasure Coast Classifieds",
        platform: "Facebook",
        status: "unclear",
        basis: "No admin answer yet",
        lastVerifiedLive: "2026-12-22",
      },
    ],
    account_integrity: { spamAdds: 0, flags: 0, appeals: 0, cleanRecord: "clean", note: "No open flags." },
    stalls: [
      {
        kind: "connector_error",
        status: "open",
        target: "Threads publish connector",
        summary: "Timed out before publish; no post was created.",
        attemptedText: "Exact attempted text for retry.",
        retryKey: "retry-key-201",
      },
    ],
    cost: { used: 10, cap: 20, burnPerDay: 0.5, warnAtPercent: 80, unit: "USD" },
    weekly_report: {
      weekLabel: "Week test",
      outcome: "1 post live and 1 affiliate bite.",
      affiliate: "One high-interest bite replied.",
      roomsOpened: ["Orlando Creators"],
      roomsClosed: [],
      integrity: "Clean record.",
      tried: "Measured tags.",
      cost: "10.00 of 20.00 USD used.",
      blocked: [],
    },
    ...overrides,
  };
}

test("seed Meta copy obeys the copy law and the lane renders live", () => {
  for (const post of seed.meta.posts_live) {
    const product = post.target === "OnlineRecycle" ? "onlinerecycle" : "youandinotai";
    const errors = validateMetaCopy(
      {
        product,
        platform: post.platform,
        text: post.copy,
        tags: post.tags,
        commentTags: post.commentTags,
        image: post.image,
      },
      cfg,
    );
    assert.deepEqual(errors, [], `seed post ${post.id} must obey the copy law`);
  }
  const view = metaView(buildMetaState(seed.meta, Date.now()), cfg, Date.now());
  assert.equal(view.agentId, "cosmo-muse-meta");
  assert.equal(view.weeklyReport.red, false);
  assert.ok(view.counts.postsLive >= 3);
  assert.equal(view.groupRuleStatus.length, 6);
  assert.ok(view.redStallCount >= 1, "seed carries red stalls for the screenshot state");
  assert.equal(view.accountIntegrity.risk, false);
});

test("Meta lane authority, approval model, receipts and affiliate display are fixed by the board", async (t) => {
  const s = await startServer();
  t.after(() => s.close());
  const { status, body: meta } = await getJson(s.base, "/api/meta");
  assert.equal(status, 200);
  assert.equal(meta.laneId, "meta");
  assert.equal(meta.agentId, "cosmo-muse-meta");
  assert.equal(meta.agentName, "Cosmo");
  assert.equal(meta.laneName, "Muse");
  assert.deepEqual(meta.surfaces, [
    "Facebook",
    "Instagram",
    "Threads",
    "Messenger",
    "Marketplace",
    "Meta Business Manager",
  ]);
  assert.match(meta.authority.claudeRule, /Claude does not gate Meta/);
  assert.match(meta.authority.dispatchRule, /cosmo-muse-meta/);
  assert.match(meta.authority.otherLanes, /Josh is the only authority/);
  assert.match(meta.authority.otherLanes, /visibility, not command/);
  assert.equal(meta.approvalModel.posts.draftGate, false);
  assert.equal(meta.approvalModel.posts.mode, "receipt_after");
  assert.equal(meta.approvalModel.moneyAndSensitive.mode, "josh_one_tap");
  assert.match(meta.approvalModel.moneyAndSensitive.note, /Finalize is the money gate/);
  assert.equal(meta.approvalModel.directMessages.mode, "josh_approves_send");
  assert.equal(meta.approvalModel.cleanup.blocking, false);
  assert.match(meta.affiliateTerms.share, /50% of memberships from subscribers they bring/);
  assert.equal(meta.affiliateTerms.tracking, "manual");
  assert.equal(meta.affiliateTerms.payouts, "manual");
  assert.equal(meta.receipts.length > 0, true);
  for (const receipt of meta.receipts) {
    assert.equal(receipt.agentId, "cosmo-muse-meta");
    assert.ok(receipt.receiptLink);
    assert.ok(receipt.traceId);
  }
  for (const post of meta.postsLive) {
    assert.equal(post.agentId, "cosmo-muse-meta");
    assert.ok(post.receiptLink);
    assert.ok(post.traceId);
    assert.ok(post.tags.length <= 3);
    assert.ok(post.commentTags.length <= 3);
  }
  for (const card of meta.approvalCards) {
    assert.equal(card.agentId, "cosmo-muse-meta");
    assert.ok(card.receiptLink);
    assert.ok(card.traceId);
    assert.ok(card.summary.length > 0);
    assert.ok(card.exactText.length > 0);
  }
  const raw = JSON.stringify(meta);
  assert.doesNotMatch(raw, /payoutDate|minimumPayout|automatedDashboard/);
  for (const bite of meta.affiliateBites) {
    assert.deepEqual(Object.keys(bite).sort(), ["at", "creator", "group", "id", "interest", "replyStatus"]);
  }
});

test("state and stream layer expose credit and filtered Claudia state only", async (t) => {
  const s = await startServer();
  t.after(() => s.close());
  const state = await getJson(s.base, "/api/state");
  assert.equal(state.status, 200);
  assert.equal(state.body.credit.agent, "Buffy");
  assert.equal(state.body.credit.platform, "Freebuff");
  assert.equal(state.body.credit.line, "Built by Buffy on Freebuff");
  assert.match(state.body.credit.streamLine, /3D stream layer converted from the Paperclip remake by Buffy on Freebuff/);
  assert.match(state.body.credit.thanks, /Freebuff/);
  assert.match(state.body.credit.archiveNote, /Trollz1004\/ANTIGRAVITY/);
  assert.equal(state.body.meta.credit.line, "Built by Buffy on Freebuff");
  assert.match(state.body.meta.credit.streamLine, /Paperclip remake/);

  const layer = await getJson(s.base, "/api/stream-layer");
  assert.equal(layer.status, 200);
  assert.deepEqual(layer.body, state.body.claudiaStream);
  assert.deepEqual(
    Object.keys(layer.body).sort(),
    [
      "affiliateBites",
      "agentId",
      "buildCredit",
      "lane",
      "pickupsBooked",
      "policy",
      "postsLive",
      "signUps",
      "streamCredit",
      "visitors",
    ].sort(),
  );
  assert.equal(layer.body.agentId, "cosmo-muse-meta");
  assert.equal(layer.body.buildCredit, "Built by Buffy on Freebuff");
  assert.match(layer.body.streamCredit, /3D stream layer converted from the Paperclip remake by Buffy on Freebuff/);
  assert.equal(layer.body.postsLive, 3);
  assert.equal(layer.body.affiliateBites, 3);
  assert.equal(layer.body.pickupsBooked, 4);
  assert.equal(layer.body.visitors, 186);
  assert.equal(layer.body.signUps, 7);
  assert.equal(layer.body.policy.founderSilent, true);
  assert.equal(layer.body.policy.aiTakesCredit, true);
  assert.match(layer.body.policy.rageBait, /the public wording rules in the house rules/i);
  assert.match(layer.body.policy.rageBait, /Product value and personality only/);
  assert.deepEqual(layer.body.policy.neverIncludes, [
    "private messages",
    "account-integrity detail",
    "names without consent",
  ]);
  const raw = JSON.stringify(layer.body);
  for (const hidden of [
    "creator-north",
    "creator-harbor",
    "creator-cedar",
    "Sorrento Neighbors",
    "Orlando Creators",
    "DC Local Dates",
    "Treasure Coast Classifieds",
    "card-101",
    "card-102",
    "card-103",
    "stall-01",
    "stall-02",
    "clean-01",
    "member #2048",
    "cleanRecord",
    "attemptedText",
    "exactText",
    "spamAdds",
  ]) {
    assert.equal(raw.includes(hidden), false, `stream layer must not leak ${hidden}`);
  }
});

test("Meta action endpoints require agent cosmo-muse-meta", async (t) => {
  const s = await startServer();
  t.after(() => s.close());
  const wrongAgent = "claude-code";
  const heartbeatRes = await sendJson(s.base, "POST", "/api/meta/heartbeat", {
    ...heartbeat(),
    agentId: wrongAgent,
  });
  assert.equal(heartbeatRes.status, 403);
  assert.match(heartbeatRes.body.error, /cosmo-muse-meta/);
  const draftRes = await sendJson(s.base, "POST", "/api/meta/draft", youAndI({ agentId: wrongAgent }));
  assert.equal(draftRes.status, 403);
  const cleanupRes = await sendJson(s.base, "POST", "/api/meta/cleanup", {
    agentId: wrongAgent,
    scope: "Facebook post",
    target: "Old copy",
    summary: "Removed stale copy.",
  });
  assert.equal(cleanupRes.status, 403);
  const cardRes = await sendJson(s.base, "POST", "/api/meta/cards", {
    agentId: wrongAgent,
    kind: "money",
    title: "Test",
    summary: "Test card",
    exactText: "Exact test text",
  });
  assert.equal(cardRes.status, 403);
});

test("heartbeat ingestion validates the contract and strips forbidden affiliate fields", async (t) => {
  const s = await startServer();
  t.after(() => s.close());

  const missing = await sendJson(s.base, "POST", "/api/meta/heartbeat", heartbeat({ cost: undefined }));
  assert.equal(missing.status, 400);
  assert.match(missing.body.error, /cost/);

  const withoutCost = heartbeat();
  delete withoutCost.cost;
  const omitted = await sendJson(s.base, "POST", "/api/meta/heartbeat", withoutCost);
  assert.equal(omitted.status, 400);
  assert.match(omitted.body.error, /cost/);

  const tooManyTags = await sendJson(
    s.base,
    "POST",
    "/api/meta/heartbeat",
    heartbeat({
      posts_live: [{ ...heartbeat().posts_live[0], tags: ["#DC", "#blonde", "#Cooking", "#Food"] }],
    }),
  );
  assert.equal(tooManyTags.status, 422);
  assert.match(tooManyTags.body.error, /exceed 3/);

  const tooManyCommentTags = await sendJson(
    s.base,
    "POST",
    "/api/meta/heartbeat",
    heartbeat({
      posts_live: [{ ...heartbeat().posts_live[0], commentTags: ["#DC", "#blonde", "#Cooking", "#Food"] }],
    }),
  );
  assert.equal(tooManyCommentTags.status, 422);
  assert.match(tooManyCommentTags.body.error, /later comment/);

  const noAttemptedText = await sendJson(
    s.base,
    "POST",
    "/api/meta/heartbeat",
    heartbeat({ stalls: [{ kind: "connector_error", status: "open", target: "Threads", summary: "Failed" }] }),
  );
  assert.equal(noAttemptedText.status, 422);
  assert.match(noAttemptedText.body.error, /attemptedText/);

  const badGroup = await sendJson(
    s.base,
    "POST",
    "/api/meta/heartbeat",
    heartbeat({
      group_rule_status: [{ ...heartbeat().group_rule_status[0], status: "promo_ok" }],
    }),
  );
  assert.equal(badGroup.status, 422);
  assert.match(badGroup.body.error, /promotion_allowed/);

  const smallTag = await sendJson(
    s.base,
    "POST",
    "/api/meta/heartbeat",
    heartbeat({ posts_live: [{ ...heartbeat().posts_live[0], tags: ["#HarleyQuinn"] }] }),
  );
  assert.equal(smallTag.status, 422);
  assert.match(smallTag.body.error, /below the 1,000,000 floor/);

  const badTagFormat = await sendJson(
    s.base,
    "POST",
    "/api/meta/heartbeat",
    heartbeat({ posts_live: [{ ...heartbeat().posts_live[0], tags: ["not a tag"] }] }),
  );
  assert.equal(badTagFormat.status, 422);
  assert.match(badTagFormat.body.error, /one plain word/);

  const instaNoImage = await sendJson(
    s.base,
    "POST",
    "/api/meta/heartbeat",
    heartbeat({
      posts_live: [
        { ...heartbeat().posts_live[0], platform: "Instagram", target: "@youandinotai", image: "" },
      ],
    }),
  );
  assert.equal(instaNoImage.status, 422);
  assert.match(instaNoImage.body.error, /Instagram never posts without an image/);

  const copyBypass = await sendJson(
    s.base,
    "POST",
    "/api/meta/heartbeat",
    heartbeat({
      posts_live: [{ ...heartbeat().posts_live[0], copy: "This has bannedword-one in it." }],
    }),
  );
  assert.equal(copyBypass.status, 422);
  assert.match(copyBypass.body.error, /receipt contract/);

  const badBite = await sendJson(
    s.base,
    "POST",
    "/api/meta/heartbeat",
    heartbeat({ affiliate_bites: [{ ...heartbeat().affiliate_bites[0], interest: "" }] }),
  );
  assert.equal(badBite.status, 422);
  assert.match(badBite.body.error, /interest/);

  const badVerified = await sendJson(
    s.base,
    "POST",
    "/api/meta/heartbeat",
    heartbeat({
      group_rule_status: [{ ...heartbeat().group_rule_status[0], lastVerifiedLive: "yesterday" }],
    }),
  );
  assert.equal(badVerified.status, 422);
  assert.match(badVerified.body.error, /lastVerifiedLive/);

  const ok = await sendJson(s.base, "POST", "/api/meta/heartbeat", heartbeat());
  assert.equal(ok.status, 200);
  assert.equal(ok.body.agentId, "cosmo-muse-meta");
  assert.equal(ok.body.postsLive.length, 1);
  assert.equal(ok.body.postsLive[0].platform, "Facebook");
  assert.equal(ok.body.postsLive[0].target, "Orlando Creators");
  assert.equal(ok.body.postsLive[0].tags.length, 2);
  assert.equal(ok.body.postsLive[0].commentTags.length, 1);
  assert.equal(ok.body.affiliateBites.length, 1);
  assert.equal(ok.body.affiliateBites[0].creator, "creator-test");
  assert.deepEqual(Object.keys(ok.body.affiliateBites[0]).sort(), [
    "at",
    "creator",
    "group",
    "id",
    "interest",
    "replyStatus",
  ]);
  const raw = JSON.stringify(ok.body.affiliateBites);
  assert.equal(raw.includes("automatedDashboard"), false);
  assert.equal(raw.includes("minimumPayout"), false);
  assert.equal(raw.includes("payoutDate"), false);
  assert.equal(raw.includes("2027-01-01"), false);
  assert.equal(ok.body.approvalCards.length, 3, "heartbeat preserves pending cards");
  assert.equal(ok.body.cleanups.length, 1, "heartbeat preserves cleanups");
  assert.equal(ok.body.weeklyReport.red, false);
  assert.equal(ok.body.counts.postsLive, 1);

  const instaOk = await sendJson(
    s.base,
    "POST",
    "/api/meta/heartbeat",
    heartbeat({
      posts_live: [
        {
          platform: "Instagram",
          target: "@youandinotai",
          url: "/posts/meta/post-301",
          timestamp: "2026-12-22T11:05:00.000Z",
          tags: ["#dating"],
          commentTags: [],
          image: "/receipts/meta/media/post-301.png",
        },
      ],
    }),
  );
  assert.equal(instaOk.status, 200);
  assert.equal(instaOk.body.postsLive[0].platform, "Instagram");
  assert.equal(instaOk.body.postsLive[0].image, "/receipts/meta/media/post-301.png");
  assert.equal(instaOk.body.postsLive[0].copy, "");
});

test("account integrity risk, cost warnings and a silent lane become red stalls", async (t) => {
  const clock = { t: Date.parse("2026-12-22T12:00:00.000Z") };
  const s = await startServer({ now: () => clock.t });
  t.after(() => s.close());

  const before = await getJson(s.base, "/api/meta");
  assert.equal(before.body.heartbeat.level, "ok");
  assert.equal(before.body.accountIntegrity.risk, false);

  const warnOnly = await sendJson(
    s.base,
    "POST",
    "/api/meta/heartbeat",
    heartbeat({ stalls: [], cost: { used: 16.5, cap: 20, burnPerDay: 0.5, warnAtPercent: 80, unit: "USD" } }),
  );
  assert.equal(warnOnly.status, 200);
  assert.equal(warnOnly.body.redStallCount, 0);
  assert.equal(warnOnly.body.status, "warn");
  assert.equal(warnOnly.body.cost.level, "warn");
  assert.ok(warnOnly.body.warnings.some((warning) => /warn before the cap/i.test(warning)));

  const risk = await sendJson(
    s.base,
    "POST",
    "/api/meta/heartbeat",
    heartbeat({
      account_integrity: { spamAdds: 1, flags: 1, appeals: 0, cleanRecord: "at risk", note: "Open flag." },
      cost: { used: 16.5, cap: 20, burnPerDay: 0.5, warnAtPercent: 80, unit: "USD" },
    }),
  );
  assert.equal(risk.status, 200);
  assert.equal(risk.body.accountIntegrity.risk, true);
  assert.ok(risk.body.redStalls.some((stall) => stall.type === "account_integrity"));
  assert.equal(risk.body.status, "critical");
  assert.equal(risk.body.cost.percent, 82.5);
  assert.equal(risk.body.cost.level, "warn");
  assert.match(risk.body.cost.warning, /warn before the cap/i);
  assert.equal(risk.body.cost.daysToCap, 7);

  const over = await sendJson(
    s.base,
    "POST",
    "/api/meta/heartbeat",
    heartbeat({
      stalls: [],
      account_integrity: { spamAdds: 0, flags: 0, appeals: 0, cleanRecord: "clean" },
      cost: { used: 21, cap: 20, burnPerDay: 0.5, unit: "USD" },
    }),
  );
  assert.equal(over.body.cost.level, "over");
  assert.equal(over.body.cost.percent, 105);
  assert.equal(over.body.redStallCount, 0);
  assert.equal(over.body.status, "warn", "cost over cap is not shown as green live");
  assert.ok(over.body.warnings.some((warning) => /cap/i.test(warning)));

  clock.t += 16 * 60_000;
  const silent = await getJson(s.base, "/api/meta");
  assert.equal(silent.body.heartbeat.level, "critical");
  assert.ok(silent.body.redStalls.some((stall) => stall.type === "silent_lane"));
  assert.equal(silent.body.status, "critical");
});

test("empty weekly Meta section shows red as a silent lane stall", async (t) => {
  const s = await startServer();
  t.after(() => s.close());
  const res = await sendJson(
    s.base,
    "POST",
    "/api/meta/heartbeat",
    heartbeat({
      weekly_report: {
        weekLabel: "Week empty",
        outcome: "",
        affiliate: "",
        roomsOpened: [],
        roomsClosed: [],
        integrity: "",
        tried: "",
        cost: "",
        blocked: [],
      },
    }),
  );
  assert.equal(res.status, 200);
  assert.equal(res.body.weeklyReport.red, true);
  assert.equal(res.body.weeklyReport.empty, true);
  assert.equal(res.body.weeklyReport.level, "critical");
  assert.match(res.body.weeklyReport.message, /silent Meta lane is a stall/);
  assert.ok(res.body.redStalls.some((stall) => stall.type === "weekly_report_empty"));

  const cleared = await sendJson(s.base, "POST", "/api/meta/heartbeat", heartbeat({ weekly_report: null }));
  assert.equal(cleared.status, 200);
  assert.equal(cleared.body.weeklyReport.red, true);
});

test("pending card approves only exact text; denial, expiry and finalize rules hold", async (t) => {
  const s = await startServer();
  t.after(() => s.close());
  const { body: meta } = await getJson(s.base, "/api/meta");
  const card = meta.pendingCards.find((item) => item.id === "card-101");
  assert.ok(card);

  const noTap = await sendJson(s.base, "POST", "/api/meta/cards/card-101/decision", {
    decision: "approve",
    text: card.exactText,
  });
  assert.equal(noTap.status, 403);
  assert.match(noTap.body.error, /tap header/);
  const afterNoTap = await getJson(s.base, "/api/meta");
  assert.equal(afterNoTap.body.pendingCards.some((item) => item.id === "card-101"), true);

  const agentTap = await sendJson(
    s.base,
    "POST",
    "/api/meta/cards/card-101/decision",
    {
      agentId: "claude-code",
      decision: "approve",
      text: card.exactText,
    },
    TAP,
  );
  assert.equal(agentTap.status, 403);
  assert.match(agentTap.body.error, /Josh's one tap/);
  const cosmosTap = await sendJson(
    s.base,
    "POST",
    "/api/meta/cards/card-101/decision",
    { agentId: "cosmo-muse-meta", decision: "approve", text: card.exactText },
    TAP,
  );
  assert.equal(cosmosTap.status, 403);
  const afterAgentTap = await getJson(s.base, "/api/meta");
  assert.equal(afterAgentTap.body.pendingCards.some((item) => item.id === "card-101"), true);

  const wrongText = await sendJson(
    s.base,
    "POST",
    "/api/meta/cards/card-101/decision",
    {
      decision: "approve",
      text: "Refund 1.00 USD to member #2048 instead.",
    },
    TAP,
  );
  assert.equal(wrongText.status, 409);
  assert.match(wrongText.body.error, /exact text/);
  assert.equal(wrongText.body.card.status, "pending");
  const afterWrong = await getJson(s.base, "/api/meta");
  assert.equal(afterWrong.body.pendingCards.some((item) => item.id === "card-101"), true);

  const approved = await sendJson(
    s.base,
    "POST",
    "/api/meta/cards/card-101/decision",
    {
      decision: "approve",
      text: card.exactText,
    },
    TAP,
  );
  assert.equal(approved.status, 200);
  assert.equal(approved.body.card.status, "approved");
  assert.equal(approved.body.card.decidedBy, "josh");
  assert.equal(approved.body.receipt.agentId, "cosmo-muse-meta");
  assert.match(approved.body.receipt.receiptLink, /card-101-approved/);
  assert.ok(approved.body.receipt.traceId);
  assert.match(approved.body.receipt.summary, /exact logged text/);

  const again = await sendJson(
    s.base,
    "POST",
    "/api/meta/cards/card-101/decision",
    {
      decision: "approve",
      text: card.exactText,
    },
    TAP,
  );
  assert.equal(again.status, 409);
  assert.match(again.body.error, /already approved/);

  const stream = await getJson(s.base, "/api/stream");
  const cardEvent = stream.body.events.find((event) => event.type === "meta.card" && /card-101/.test(event.summary));
  assert.ok(cardEvent);
  assert.equal(JSON.stringify(stream.body).includes(card.exactText), false, "stream event never carries the exact card text");

  const dm = await sendJson(s.base, "POST", "/api/meta/cards", {
    agentId: "cosmo-muse-meta",
    kind: "direct_message",
    title: "Direct message · test creator",
    summary: "Reply to a creator about affiliate terms.",
    exactText: "Exact DM draft text for Josh's approval.",
    expiresInMin: 30,
  });
  assert.equal(dm.status, 201);
  assert.equal(dm.body.card.pending, true);
  assert.equal(dm.body.receipt.agentId, "cosmo-muse-meta");
  const denied = await sendJson(
    s.base,
    "POST",
    `/api/meta/cards/${dm.body.card.id}/decision`,
    {
      decision: "deny",
    },
    TAP,
  );
  assert.equal(denied.status, 200);
  assert.equal(denied.body.card.status, "denied");
  assert.match(denied.body.receipt.action, /card\.direct_message\.denied/);

  const money = await sendJson(s.base, "POST", "/api/meta/cards", {
    agentId: "cosmo-muse-meta",
    kind: "money",
    title: "Finalize tool cap top-up",
    summary: "Add usage headroom before the cap.",
    exactText: "Top up the Meta usage cap by 10.00 USD.",
    expiresInMin: 25,
  });
  assert.equal(money.status, 201);
  const moneyApproved = await sendJson(
    s.base,
    "POST",
    `/api/meta/cards/${money.body.card.id}/decision`,
    {
      decision: "approve",
      text: "Top up the Meta usage cap by 10.00 USD.",
    },
    TAP,
  );
  assert.equal(moneyApproved.status, 200);
  assert.match(moneyApproved.body.receipt.summary, /Finalize is the money gate/);

  const expiring = await sendJson(s.base, "POST", "/api/meta/cards", {
    agentId: "cosmo-muse-meta",
    kind: "refund",
    title: "Expired refund card",
    summary: "Refund a small charge.",
    exactText: "Refund 5.00 USD to member #9001.",
    expiresInMin: 0,
  });
  assert.equal(expiring.status, 201);
  const expired = await sendJson(
    s.base,
    "POST",
    `/api/meta/cards/${expiring.body.card.id}/decision`,
    {
      decision: "approve",
      text: "Refund 5.00 USD to member #9001.",
    },
    TAP,
  );
  assert.equal(expired.status, 409);
  assert.match(expired.body.error, /Card expired\. Nothing was sent or posted\./);
  assert.equal(expired.body.card.status, "expired");
  const metaAfter = await getJson(s.base, "/api/meta");
  const expiredCard = metaAfter.body.decidedCards.find((item) => item.id === expiring.body.card.id);
  assert.equal(expiredCard.status, "expired");
  assert.ok(metaAfter.body.redStalls.some((stall) => /expired/.test(stall.title)));
  const receipts = metaAfter.body.receipts.filter((receipt) => /card\.refund\.approved/.test(receipt.action) && receipt.receiptLink.includes(expiring.body.card.id));
  assert.equal(receipts.length, 0, "an expired card never gets an approval receipt");
  const streamAfter = await getJson(s.base, "/api/stream");
  assert.equal(
    streamAfter.body.events.some((event) => event.summary?.includes(expiring.body.card.id)),
    false,
    "an expired card never posts a card event",
  );

  const badKind = await sendJson(s.base, "POST", "/api/meta/cards", {
    agentId: "cosmo-muse-meta",
    kind: "post_like",
    title: "Bad",
    summary: "Bad",
    exactText: "Bad",
  });
  assert.equal(badKind.status, 422);
});

test("promo drafting hard-blocks participation-only and unclear groups, and keeps no draft gate", async (t) => {
  const s = await startServer();
  t.after(() => s.close());
  const before = await getJson(s.base, "/api/meta");

  const allowed = await sendJson(s.base, "POST", "/api/meta/draft", youAndI());
  assert.equal(allowed.status, 200);
  assert.equal(allowed.body.ok, true);
  assert.equal(allowed.body.valid, true);
  assert.equal(allowed.body.approvalRequired, false);
  assert.equal(allowed.body.gate, "receipt_after");
  assert.match(allowed.body.mode, /No draft gate/);
  assert.equal(allowed.body.preview.group, "Orlando Creators");

  const after = await getJson(s.base, "/api/meta");
  assert.equal(after.body.pendingCards.length, before.body.pendingCards.length, "no draft gate card was created");

  for (const group of ["Sorrento Neighbors", "Florida Dating Chat"]) {
    const blocked = await sendJson(s.base, "POST", "/api/meta/draft", youAndI({ group }));
    assert.equal(blocked.status, 409);
    assert.equal(blocked.body.blocked, true);
    assert.equal(blocked.body.groupStatus, "participation_only");
    assert.match(blocked.body.error, /hard-blocked/);
    assert.match(blocked.body.error, /participation only/);
  }
  const unclear = await sendJson(s.base, "POST", "/api/meta/draft", youAndI({ group: "Treasure Coast Classifieds" }));
  assert.equal(unclear.status, 409);
  assert.equal(unclear.body.groupStatus, "unclear");

  const unknown = await sendJson(s.base, "POST", "/api/meta/draft", youAndI({ group: "No Such Group" }));
  assert.equal(unknown.status, 409);
  assert.equal(unknown.body.groupStatus, "unclear");

  const recycleAllowed = await sendJson(s.base, "POST", "/api/meta/draft", onlineRecycle());
  assert.equal(recycleAllowed.status, 200);
  assert.equal(recycleAllowed.body.approvalRequired, false);
});

test("copy law blocks every public-copy defect and template rule", async (t) => {
  const s = await startServer();
  t.after(() => s.close());
  const base = cfg.templates.youandinotai.text;

  const cases = [
    [youAndI({ image: "" }), /Instagram never posts without an image/],
    [youAndI({ image: "x" }), /Instagram never posts without an image/],
    [youAndI({ text: `${base} Thousands of happy members trust us.` }), /user counts/i],
    // Use placeholder forbidden word from example file
    [youAndI({ text: `${base} This has bannedword-one in it.` }), /Example placeholder/],
    [youAndI({ text: base.replace("Adults 18+ only. ", "") }), /adults 18\+/i],
    [youAndI({ text: `${base} Bot-Shield signs people up at signup.` }), /before they can chat/],
    [youAndI({ text: "Adults 18+ only. I built YouAndINotAI. Bot-Shield keeps things safe." }), /before they can chat/],
    [youAndI({ text: `${base} Join 10,000 happy members.` }), /user counts/i],
    [youAndI({ text: `${base} Testimonials say everyone loves it.` }), /user counts/i],
    [youAndI({ text: base.replace("I built", "We made") }), /I built/],
    [youAndI({ tags: ["#DC", "#blonde", "#Cooking", "#Food"] }), /At most 3 tags/],
    [youAndI({ commentTags: ["#DC", "#blonde", "#Cooking", "#Food"] }), /At most 3 tags in a later comment/],
    [youAndI({ tags: ["#HarleyQuinn"] }), /5,000 audience.*below the 1,000,000 floor|Small clever tags are a defect/],
    [youAndI({ tags: ["#NotARealTag"] }), /not in the measured tag list/],
    [youAndI({ platform: "X" }), /Meta surface owned by Cosmo/],
  ];
  for (const [payload, pattern] of cases) {
    const res = await sendJson(s.base, "POST", "/api/meta/draft", payload);
    assert.equal(res.status, 422, `expected 422 for ${JSON.stringify(payload.text ?? payload.tags ?? payload.platform)}`);
    assert.equal(Array.isArray(res.body.errors), true);
    assert.match(res.body.error, pattern);
  }

  const recycleBase = cfg.templates.onlinerecycle.text;
  const recycleCases = [
    [onlineRecycle({ text: `${recycleBase} We also take phones and tablets.` }), /PCs and laptops only/],
    [onlineRecycle({ text: `${recycleBase} We also take iPhones.` }), /PCs and laptops only/],
    [onlineRecycle({ text: `${recycleBase} Data wiping included.` }), /data wiping/i],
    [onlineRecycle({ text: `${recycleBase} Staffed hours are 9 to 5.` }), /staffed hours/i],
    [onlineRecycle({ text: `${recycleBase} We are staffed 9 to 5.` }), /staffed hours/i],
    [onlineRecycle({ text: `${recycleBase} Open daily 9 to 5.` }), /staffed hours/i],
    [onlineRecycle({ text: `${recycleBase} No landfill, ever.` }), /no landfill/i],
    [onlineRecycle({ text: `${recycleBase} We never send anything to the landfill.` }), /no landfill/i],
    // Use placeholder forbidden word from example file
    [onlineRecycle({ text: `${recycleBase} This has bannedword-two in it.` }), /Example placeholder/],
    [
      onlineRecycle({
        text: "I built OnlineRecycle for PCs and laptops only. Pickups in 32776 only, unless the load is really valuable; the truck gets 13 MPG. Drop off PCs or laptops free, anytime in Sorrento 32776, no appointment.",
      }),
      /drop-off first/i,
    ],
    [onlineRecycle({ text: recycleBase.replace("no appointment", "by appointment") }), /no appointment/i],
    [onlineRecycle({ text: recycleBase.replace("13 MPG", "great mileage") }), /13 MPG/],
    [onlineRecycle({ text: recycleBase.replace("really valuable", "nearby") }), /valuable/],
  ];
  for (const [payload, pattern] of recycleCases) {
    const res = await sendJson(s.base, "POST", "/api/meta/draft", payload);
    assert.equal(res.status, 422);
    assert.match(res.body.error, pattern);
  }

  const validDc = await sendJson(s.base, "POST", "/api/meta/draft", youAndI({ tags: ["#DC", "#blonde", "#Cooking"], commentTags: ["#HarleyQuinn"] }));
  assert.equal(validDc.status, 422, "small tag in comment is also rejected");
  const validBlonde = await sendJson(s.base, "POST", "/api/meta/draft", youAndI({ tags: ["#DC"], commentTags: ["#blonde", "#Cooking"] }));
  assert.equal(validBlonde.status, 200);
});

test("cleanup is pre-authorized: logged with a receipt and never blocked", async (t) => {
  const s = await startServer();
  t.after(() => s.close());
  const before = await getJson(s.base, "/api/meta");

  const res = await sendJson(s.base, "POST", "/api/meta/cleanup", {
    agentId: "cosmo-muse-meta",
    action: "Removed stale copy",
    scope: "Facebook comment",
    target: "Comment on a group thread",
    summary: "Removed stale copy that claimed a service the lane does not offer.",
    removed: ["old comment"],
  });
  assert.equal(res.status, 201);
  assert.equal(res.body.blocked, false);
  assert.equal(res.body.cleanup.agentId, "cosmo-muse-meta");
  assert.match(res.body.cleanup.receiptLink, /\/receipts\/meta\/cleanups\/clean-\d+/);
  assert.equal(res.body.receipt.agentId, "cosmo-muse-meta");
  assert.equal(res.body.receipt.action, "cleanup.completed");
  assert.ok(res.body.receipt.traceId);

  const after = await getJson(s.base, "/api/meta");
  assert.equal(after.body.cleanups.length, before.body.cleanups.length + 1);
  assert.equal(after.body.pendingCards.length, before.body.pendingCards.length, "cleanup never queues an approval card");
  assert.equal(after.body.cleanups.some((cleanup) => cleanup.id === res.body.cleanup.id), true);

  const stream = await getJson(s.base, "/api/stream");
  assert.ok(stream.body.events.some((event) => event.type === "meta.cleanup"));

  const missing = await sendJson(s.base, "POST", "/api/meta/cleanup", {
    agentId: "cosmo-muse-meta",
    scope: "Facebook post",
  });
  assert.equal(missing.status, 422);
});
