import { useState } from "react";
import { Icon } from "./icons.jsx";
import { api } from "./api.js";
import { classNames, formatDate, timeAgo } from "./utils.js";

const EXTERNAL_LINK = new RegExp("^https?:" + "//" + "\\S+$", "i");

const CARD_KIND = {
  money: "Money",
  refund: "Refund",
  case: "Case",
  account_security: "Account & security",
  direct_message: "Direct message",
};

const GROUP_STATUS = {
  promotion_allowed: { label: "Promotion allowed", tone: "ok" },
  participation_only: { label: "Participation only", tone: "warn" },
  unclear: { label: "Unclear — treat as participation only", tone: "danger" },
};

const STALL_KIND = {
  approval_card_timeout: "Approval card timeout",
  connector_error: "Connector error",
  blocked_post: "Blocked post",
};

const CARD_STATUS_TONE = {
  pending: "warn",
  approved: "ok",
  denied: "",
  expired: "danger",
};

function TonePill({ tone, children }) {
  return (
    <span className={classNames("pill", tone && `pill-${tone}`)}>
      <span className="pill-dot" aria-hidden="true" />
      {children}
    </span>
  );
}

function Block({ title, action, children, className = "" }) {
  return (
    <section className={`card panel ${className}`}>
      <div className="panel-head">
        <h2 className="section-label">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function LinkText({ href, label }) {
  if (!href) return <span className="mono meta-muted">no link</span>;
  if (EXTERNAL_LINK.test(href)) {
    return (
      <a className="meta-link mono" href={href} target="_blank" rel="noreferrer">
        {label ?? href}
      </a>
    );
  }
  return <span className="meta-link mono">{label ?? href}</span>;
}

function Tags({ tags, emptyLabel = "No tags" }) {
  if (!Array.isArray(tags) || tags.length === 0) return <span className="meta-muted">{emptyLabel}</span>;
  return (
    <span className="meta-tags">
      {tags.map((tag) => (
        <span className="meta-tag mono" key={tag}>
          {tag}
        </span>
      ))}
    </span>
  );
}

function cardDeadline(card, now) {
  if (card.status === "pending") {
    const total = Math.max(0, Math.round((Date.parse(card.expiresAt) - now) / 1000));
    if (total >= 60) return `Expires in ${Math.ceil(total / 60)} min`;
    return "Expires in under 1 min";
  }
  if (card.status === "expired") return "Expired — nothing sent or posted";
  if (card.status === "approved") return `Approved by Josh ${timeAgo(card.decidedAt, now)}`;
  if (card.status === "denied") return `Denied by Josh ${timeAgo(card.decidedAt, now)}`;
  return card.status;
}

function ApprovalCardBody({ card, now }) {
  const tone = CARD_STATUS_TONE[card.status] ?? "";
  return (
    <>
      <div className="meta-card-head">
        <span className="meta-card-kind mono">{CARD_KIND[card.kind] ?? card.kind}</span>
        <span className="mono meta-muted">{card.id}</span>
        <TonePill tone={tone}>{cardDeadline(card, now)}</TonePill>
      </div>
      <h3 className="meta-card-title">{card.title}</h3>
      <p className="meta-outcome">{card.summary}</p>
      <div className="meta-exact-wrap">
        <span className="meta-exact-label">Exact text — approval covers only this text</span>
        <pre className="meta-exact">{card.exactText}</pre>
      </div>
      <div className="meta-action-meta">
        <span>
          Receipt <LinkText href={card.receiptLink} />
        </span>
        <span className="mono">agent {card.agentId}</span>
        <span className="mono">trace {card.traceId}</span>
      </div>
    </>
  );
}

function ApprovalQueue({ meta, now, onRefresh }) {
  const [busyId, setBusyId] = useState(null);
  const [message, setMessage] = useState(null);

  async function decide(card, decision) {
    setBusyId(card.id);
    setMessage(null);
    try {
      const payload = decision === "approve" ? { decision, text: card.exactText } : { decision };
      const res = await api.decideMetaCard(card.id, payload);
      setMessage({
        tone: "ok",
        text: `Card ${card.id} ${decision === "approve" ? "approved" : "denied"}. Receipt ${res.receipt.receiptLink} · agent ${res.receipt.agentId} · trace ${res.receipt.traceId}.`,
      });
      await onRefresh();
    } catch (error) {
      setMessage({ tone: "error", text: error.message });
      await onRefresh();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Block
      title="Needs Josh's tap"
      className={classNames("meta-queue", meta.pendingCards.length > 0 && "has-pending")}
      action={
        <span className="meta-mini">
          {meta.pendingCards.length} pending · {meta.decidedCards.length} decided or expired
        </span>
      }
    >
      <p className="panel-note meta-queue-note">
        Money, refunds, cases, account and security settings, and direct messages to individuals wait here for
        Josh's one tap. Finalize is the money gate. Outcome comes first, never buried. Posts never stop here.
      </p>
      {message ? (
        <p className={classNames("form-msg", message.tone === "error" && "error")} role="status">
          {message.text}
        </p>
      ) : null}
      {meta.pendingCards.length === 0 ? (
        <div className="empty meta-empty">
          <Icon name="check" size={26} />
          <p>No card waits for Josh's tap. New money, case, security, or direct-message cards land here first.</p>
        </div>
      ) : (
        <div className="meta-queue-list">
          {meta.pendingCards.map((card) => (
            <article className="meta-approval-card" key={card.id}>
              <ApprovalCardBody card={card} now={now} />
              <div className="meta-card-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={busyId === card.id}
                  onClick={() => decide(card, "approve")}
                >
                  {busyId === card.id ? "Saving..." : card.kind === "direct_message" ? "Approve exact text for send" : "Approve exact text"}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={busyId === card.id}
                  onClick={() => decide(card, "deny")}
                >
                  Deny
                </button>
                <span className="meta-card-gate">
                  {card.kind === "direct_message"
                    ? "Cosmo drafts; Josh approves sending. Posts are Cosmo's; people are Josh's."
                    : card.kind === "refund" || card.kind === "money"
                      ? "Josh's tap always. Finalize is the money gate."
                      : "Josh's tap always for account, security, and cases."}
                </span>
              </div>
            </article>
          ))}
        </div>
      )}
      {meta.decidedCards.length > 0 ? (
        <details className="meta-history">
          <summary>Decided and expired cards ({meta.decidedCards.length})</summary>
          <div className="meta-history-list">
            {meta.decidedCards.map((card) => (
              <article className="meta-history-card" key={card.id}>
                <ApprovalCardBody card={card} now={now} />
                {card.status === "expired" ? (
                  <p className="meta-red-note">Expired card means nothing posted or sent. Open a new card with the exact text to retry.</p>
                ) : null}
              </article>
            ))}
          </div>
        </details>
      ) : null}
    </Block>
  );
}

function splitTags(value) {
  return String(value ?? "")
    .split(/[\s,]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function templateForm(meta, product) {
  const template = meta.templates?.[product] ?? {};
  const allowed = meta.groupRuleStatus.find((group) => group.promoDraftAllowed);
  return {
    product,
    platform: template.platform ?? "Instagram",
    group: allowed?.group ?? meta.groupRuleStatus[0]?.group ?? "",
    text: template.text ?? "",
    tags: (template.tags ?? []).join(" "),
    commentTags: (template.commentTags ?? []).join(" "),
    image: template.image ?? "",
  };
}

function DraftCheck({ meta }) {
  const [form, setForm] = useState(() => templateForm(meta, "youandinotai"));
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const selectedGroup = meta.groupRuleStatus.find((group) => group.group === form.group);

  function update(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
    setResult(null);
  }

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setResult(null);
    try {
      const res = await api.checkMetaDraft({
        agentId: meta.agentId,
        product: form.product,
        platform: form.platform,
        group: form.group,
        text: form.text,
        tags: splitTags(form.tags),
        commentTags: splitTags(form.commentTags),
        image: form.image,
      });
      setResult({ ok: true, data: res });
    } catch (error) {
      setResult({ ok: false, status: error.status, data: error.data ?? { error: error.message } });
    } finally {
      setBusy(false);
    }
  }

  const blocked = result?.status === 409 && result.data?.blocked;
  const errors = blocked
    ? []
    : Array.isArray(result?.data?.errors)
      ? result.data.errors
      : result?.data?.error
        ? [result.data.error]
        : [];

  return (
    <div className="meta-draft">
      <div className="meta-draft-head">
        <h3 className="section-label">Draft check · promo template</h3>
        <p className="panel-note inline">
          Same rule engine Cosmo's lane uses. It runs the group-rule hard block and the copy law, then records no
          draft gate. Nothing is posted or approved here.
        </p>
      </div>
      <form className="meta-draft-form" onSubmit={submit}>
        <div className="form-grid meta-draft-grid">
          <label className="field">
            <span>Product</span>
            <select
              value={form.product}
              onChange={(event) => {
                setResult(null);
                setForm(templateForm(meta, event.target.value));
              }}
            >
              {Object.entries(meta.templates).map(([id, template]) => (
                <option value={id} key={id}>
                  {template.label ?? id}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Surface</span>
            <select value={form.platform} onChange={(event) => update("platform", event.target.value)}>
              {meta.platforms.map((platform) => (
                <option value={platform} key={platform}>
                  {platform}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Group room</span>
            <select value={form.group} onChange={(event) => update("group", event.target.value)}>
              {meta.groupRuleStatus.map((group) => (
                <option value={group.group} key={group.group}>
                  {group.group} — {GROUP_STATUS[group.status]?.label ?? group.status}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Image reference (required on Instagram)</span>
            <input
              type="text"
              value={form.image}
              onChange={(event) => update("image", event.target.value)}
              placeholder="/receipts/meta/media/..."
            />
          </label>
        </div>
        {selectedGroup ? (
          <p
            className={classNames(
              "meta-group-hint",
              selectedGroup.promoDraftAllowed ? "is-allowed" : "is-blocked",
            )}
          >
            {selectedGroup.promoDraftAllowed
              ? `Promotion allowed: ${selectedGroup.basis}. Last verified live ${formatDate(selectedGroup.lastVerifiedLive)}.`
              : `Hard block: ${selectedGroup.group} is ${GROUP_STATUS[selectedGroup.status]?.label ?? selectedGroup.status}. ${selectedGroup.basis}. Promo drafting is blocked before copy is checked.`}
          </p>
        ) : null}
        <label className="field">
          <span>Public copy</span>
          <textarea rows={5} value={form.text} onChange={(event) => update("text", event.target.value)} />
        </label>
        <div className="form-grid">
          <label className="field">
            <span>Tags in post · max 3, plain words from the tag table</span>
            <input
              type="text"
              value={form.tags}
              onChange={(event) => update("tags", event.target.value)}
              placeholder="#dating #DC #Single"
            />
          </label>
          <label className="field">
            <span>Tags in later comment · max 3 more</span>
            <input
              type="text"
              value={form.commentTags}
              onChange={(event) => update("commentTags", event.target.value)}
              placeholder="#blonde #Cooking"
            />
          </label>
        </div>
        <div className="form-actions">
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? "Checking..." : "Check draft & group rule"}
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              setForm(templateForm(meta, form.product));
              setResult(null);
            }}
          >
            Reset template
          </button>
        </div>
      </form>
      {result ? (
        result.ok ? (
          <div className="meta-result meta-result-ok" role="status">
            <strong>Pass — no draft gate. Receipt after.</strong>
            <span>
              Group rule allows promo in {result.data.preview.group}. Copy law and 3 + 3 tag limit hold.{" "}
              {result.data.mode} approvalRequired: false.
            </span>
          </div>
        ) : (
          <div className="meta-result meta-result-block" role="status">
            <strong>
              {blocked ? "Hard block — promo drafting stopped" : "Blocked by copy law or tag rules"}
            </strong>
            <span>
              {blocked
                ? result.data.error
                : `${errors.length} issue${errors.length === 1 ? "" : "s"} found. Fix the copy or tags and check again.`}
            </span>
            {errors.length > 0 ? (
              <ul className="meta-error-list">
                {errors.map((error) => (
                  <li key={error}>{error}</li>
                ))}
              </ul>
            ) : null}
          </div>
        )
      ) : null}
    </div>
  );
}

export function MetaView({ data, now, onRefresh }) {
  const meta = data.meta;
  const credit = data.credit ?? {};
  const stream = meta.claudiaStream ?? data.claudiaStream ?? {};
  const statusTone = meta.status === "critical" ? "danger" : meta.status === "warn" ? "warn" : "ok";
  const statusLabel =
    meta.status === "critical"
      ? `${meta.redStallCount} red stall${meta.redStallCount === 1 ? "" : "s"}`
      : meta.status === "warn"
        ? "Watch"
        : "Live";
  const heartbeatLabel = meta.heartbeat.at ? timeAgo(meta.heartbeat.at, now) : "never";

  return (
    <div className="view meta-view">
      <div className="card policy-card meta-policy">
        <div className="policy-head">
          <Icon name="meta" />
          <div>
            <h2 className="section-label">
              Meta lane · {meta.agentName} ({meta.laneName})
            </h2>
            <p>{meta.authority.rule}</p>
          </div>
          <TonePill tone={statusTone}>{statusLabel}</TonePill>
        </div>
        <div className="meta-policy-grid">
          <div>
            <span className="meta-k">Agent id</span>
            <strong className="mono">{meta.agentId}</strong>
          </div>
          <div>
            <span className="meta-k">Heartbeat</span>
            <strong>
              <TonePill tone={meta.heartbeat.level === "critical" ? "danger" : meta.heartbeat.level === "warn" ? "warn" : "ok"}>
                {meta.heartbeat.level} · {heartbeatLabel}
              </TonePill>
            </strong>
          </div>
          <div>
            <span className="meta-k">Posts mode</span>
            <strong>Receipt after · no draft gate</strong>
          </div>
          <div>
            <span className="meta-k">Lane authority</span>
            <strong>Josh is the only authority; oversight is visibility, not command.</strong>
          </div>
        </div>
        <div className="chip-row meta-surfaces">
          {meta.surfaces.map((surface) => (
            <span className="chip" key={surface}>
              {surface}
            </span>
          ))}
        </div>
        <p className="panel-note">
          {meta.authority.claudeRule} {meta.authority.otherLanes} {meta.authority.dispatchRule} The board displays the
          lane and never impersonates it; every Meta action carries agent id {meta.agentId}, a trace, and a receipt
          link.
        </p>
        <p className="meta-contract mono">Heartbeat contract: {meta.heartbeatContract.join(" · ")}</p>
      </div>

      {meta.redStallCount > 0 ? (
        <div className="alert meta-alert" role="status">
          <div className="alert-icon meta-alert-icon" aria-hidden="true">
            <Icon name="alert" />
          </div>
          <div className="alert-copy">
            <strong>
              {meta.redStallCount} red Meta stall{meta.redStallCount === 1 ? "" : "s"} — same severity as a dead runner
            </strong>
            <span>{meta.redStalls.map((stall) => stall.title).join(" · ")}</span>
          </div>
          <a className="btn btn-secondary" href="#/stream">
            Open stream
          </a>
        </div>
      ) : meta.status === "warn" ? (
        <div className="card meta-live-strip meta-watch-strip" role="status">
          <Icon name="alert" />
          <span>
            Meta lane watch: heartbeat {heartbeatLabel}.{" "}
            {meta.warnings?.length ? meta.warnings.join(" ") : "Check warnings before the next action."}
          </span>
        </div>
      ) : (
        <div className="card meta-live-strip">
          <Icon name="check" />
          <span>Meta lane is live: heartbeat {heartbeatLabel}, record state clean, no red stalls.</span>
        </div>
      )}

      <div className="meta-stat-grid">
        <div className="card meta-stat">
          <span>Posts live</span>
          <strong>{meta.counts.postsLive}</strong>
          <small>Receipt after · no draft gate</small>
        </div>
        <div className="card meta-stat">
          <span>Affiliate bites</span>
          <strong>{meta.counts.affiliateBites}</strong>
          <small>50% of memberships · manual tracking and payouts</small>
        </div>
        <div className="card meta-stat">
          <span>Needs Josh's tap</span>
          <strong>{meta.counts.pendingCards}</strong>
          <small>Money, cases, security, and people</small>
        </div>
        <div className={classNames("card meta-stat", meta.redStallCount > 0 && "is-red")}>
          <span>Red stalls</span>
          <strong>{meta.redStallCount}</strong>
          <small>{meta.counts.groups} group rules · {meta.counts.promotionAllowedGroups} open to promo</small>
        </div>
      </div>

      <ApprovalQueue meta={meta} now={now} onRefresh={onRefresh} />

      <div className="meta-columns">
        <Block
          title="Posts live"
          action={<span className="meta-mini">Agent {meta.agentId}</span>}
          className="meta-posts"
        >
          <div className="meta-post-list">
            {meta.postsLive.map((post) => (
              <article className="meta-post" key={post.id}>
                <div className="meta-post-head">
                  <TonePill tone="ok">{post.platform}</TonePill>
                  <strong>{post.target}</strong>
                  <span className="meta-muted">{timeAgo(post.postedAt, now)}</span>
                  <span className="mono meta-muted">{post.id}</span>
                </div>
                {post.copy ? <p className="meta-copy">{post.copy}</p> : null}
                <div className="meta-post-tags">
                  <div>
                    <span className="meta-k">Tags in post · max 3</span>
                    <Tags tags={post.tags} />
                  </div>
                  <div>
                    <span className="meta-k">Tags in later comment · max 3 more</span>
                    <Tags tags={post.commentTags} emptyLabel="No comment tags" />
                  </div>
                </div>
                <div className="meta-action-meta">
                  <span>
                    URL / receipt <LinkText href={post.url} />
                  </span>
                  <span>
                    Receipt <LinkText href={post.receiptLink} />
                  </span>
                  <span className="mono">agent {post.agentId}</span>
                  <span className="mono">trace {post.traceId}</span>
                </div>
              </article>
            ))}
          </div>
          <p className="panel-note">
            Posts are Cosmo's. Slow burn on the date-app lane: post inside the rules, receipt after. The board never
            re-imposes a draft gate. Max 3 tags in the post and 3 more in a later comment; never 10-tag spam, never
            clickbait. Instagram never posts without an image.
          </p>
        </Block>

        <div className="meta-side-stack">
          <Block title="Affiliate bites">
            <p className="meta-terms">
              <strong>Terms:</strong> {meta.affiliateTerms.share}. Tracking and payouts are manual. The board never
              shows an automated payout dashboard, a minimum payout, or a payout date Josh has not confirmed.
            </p>
            <div className="meta-list">
              {meta.affiliateBites.map((bite) => (
                <div className="meta-list-row" key={bite.id}>
                  <div>
                    <strong>{bite.creator}</strong>
                    <span className="meta-muted"> · {bite.group}</span>
                  </div>
                  <div className="meta-row-meta">
                    <TonePill tone={bite.interest === "high" ? "ok" : bite.interest === "medium" ? "warn" : ""}>
                      {bite.interest} interest
                    </TonePill>
                    <span className="meta-status-text">{bite.replyStatus}</span>
                    <span className="meta-muted">{timeAgo(bite.at, now)}</span>
                  </div>
                </div>
              ))}
            </div>
          </Block>

          <Block title="Account integrity">
            <div className={classNames("meta-integrity", meta.accountIntegrity.risk ? "is-red" : "is-clean")}>
              <div className="meta-integrity-top">
                <Icon name={meta.accountIntegrity.risk ? "alert" : "shield"} />
                <strong>
                  {meta.accountIntegrity.risk
                    ? "Record at risk — red stall, same severity as a dead runner"
                    : "Clean record outranks reach"}
                </strong>
              </div>
              <dl className="meta-integrity-grid">
                <div>
                  <dt>Clean-record state</dt>
                  <dd>{meta.accountIntegrity.cleanRecord}</dd>
                </div>
                <div>
                  <dt>Spam adds</dt>
                  <dd>{meta.accountIntegrity.spamAdds}</dd>
                </div>
                <div>
                  <dt>Flags</dt>
                  <dd>{meta.accountIntegrity.flags}</dd>
                </div>
                <div>
                  <dt>Appeals</dt>
                  <dd>{meta.accountIntegrity.appeals}</dd>
                </div>
              </dl>
              <p className="panel-note">{meta.accountIntegrity.note}</p>
              <p className="meta-muted meta-tiny">
                Checked {timeAgo(meta.accountIntegrity.lastCheckedAt, now)}. A risk to the record is a red stall, same
                severity as a dead runner.
              </p>
            </div>
          </Block>
        </div>
      </div>

      <Block
        title="Group rule status"
        action={<span className="meta-mini">Hard block before drafting any promo post</span>}
      >
        <div className="meta-groups">
          {meta.groupRuleStatus.map((group) => {
            const info = GROUP_STATUS[group.status] ?? GROUP_STATUS.unclear;
            return (
              <article className={classNames("meta-group", !group.promoDraftAllowed && "is-blocked")} key={group.group}>
                <div className="meta-group-head">
                  <strong>{group.group}</strong>
                  <span className="meta-muted">{group.platform}</span>
                </div>
                <div className="meta-row-meta">
                  <TonePill tone={info.tone}>{info.label}</TonePill>
                  <span className={classNames("meta-block-state", group.promoDraftAllowed ? "is-allowed" : "is-blocked")}>
                    {group.promoDraftAllowed ? "Promo draft allowed" : "Promo draft hard-blocked"}
                  </span>
                </div>
                <p className="meta-group-basis">{group.basis}</p>
                <p className="meta-muted meta-tiny">Last verified live {formatDate(group.lastVerifiedLive)}</p>
              </article>
            );
          })}
        </div>
        <p className="panel-note">
          Rooms that ban promotion are participation only. Any group that is not promotion allowed (including unclear)
          is hard-blocked by the server before a promo post can be drafted. No link-dropping in rooms that ban it;
          original accounts only.
        </p>
      </Block>

      <div className="meta-columns">
        <Block
          title="Stalls & exact attempted text"
          action={<span className="meta-mini">{meta.stalls.filter((stall) => stall.red).length} open or expired</span>}
        >
          <div className="meta-list">
            {meta.stalls.map((stall) => (
              <article className={classNames("meta-stall", stall.red && "is-red")} key={stall.id}>
                <div className="meta-card-head">
                  <span className="meta-card-kind mono">{STALL_KIND[stall.kind] ?? stall.kind}</span>
                  <span className="mono meta-muted">{stall.id}</span>
                  <TonePill tone={stall.red ? "danger" : "ok"}>{stall.status}</TonePill>
                </div>
                <strong>{stall.target}</strong>
                <p className="meta-stall-summary">{stall.summary}</p>
                <div className="meta-exact-wrap">
                  <span className="meta-exact-label">Exact attempted text logged</span>
                  <pre className="meta-exact">{stall.attemptedText}</pre>
                </div>
                <div className="meta-action-meta">
                  {stall.retryKey ? <span className="mono">retry key {stall.retryKey}</span> : null}
                  {stall.cardId ? <span className="mono">card {stall.cardId}</span> : null}
                  <span>
                    Receipt <LinkText href={stall.receiptLink} />
                  </span>
                  <span className="mono">agent {stall.agentId}</span>
                  <span className="mono">trace {stall.traceId}</span>
                </div>
                {stall.kind === "approval_card_timeout" ? (
                  <p className="meta-red-note">
                    Expired card means nothing posted or sent. A pending card approves only the exact text its summary
                    describes.
                  </p>
                ) : null}
              </article>
            ))}
          </div>
          <p className="panel-note">
            Every stall logs exact attempted text so retries never duplicate. A retry reuses the logged text and key. A
            pending card never approves different text. Expired card means nothing posted. An unresolved stall is a
            red stall, same severity as a dead runner.
          </p>
        </Block>

        <Block
          title="Cost & caps"
          action={
            <TonePill tone={meta.cost.level === "over" ? "danger" : meta.cost.level === "warn" ? "warn" : "ok"}>
              {meta.cost.percent}% of cap
            </TonePill>
          }
        >
          <div className="meta-cost-numbers">
            <div>
              <span className="meta-k">Usage</span>
              <strong>
                {meta.cost.used.toFixed(2)} / {meta.cost.cap.toFixed(2)} {meta.cost.unit}
              </strong>
            </div>
            <div>
              <span className="meta-k">Burn rate</span>
              <strong>
                {meta.cost.burnPerDay.toFixed(2)} {meta.cost.unit}/day
              </strong>
            </div>
            <div>
              <span className="meta-k">Warn before cap</span>
              <strong>{meta.cost.warnAtPercent}%</strong>
            </div>
            <div>
              <span className="meta-k">At this burn</span>
              <strong>{meta.cost.daysToCap === null ? "no burn logged" : `${meta.cost.daysToCap} days to cap`}</strong>
            </div>
          </div>
          <div
            className="meta-cost-bar"
            role="progressbar"
            aria-label="Meta lane usage against cap"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.min(100, Math.max(0, meta.cost.percent))}
          >
            <span
              className={classNames("meta-cost-fill", `tone-${meta.cost.level}`)}
              style={{ width: `${Math.min(100, meta.cost.percent)}%` }}
            />
            <span
              className="meta-cost-mark"
              style={{ left: `${meta.cost.warnAtPercent}%` }}
              title={`Warn at ${meta.cost.warnAtPercent}%`}
            />
          </div>
          <p className="meta-cost-legend">
            <span className="meta-cost-mark-key" aria-hidden="true" /> Warn marker at {meta.cost.warnAtPercent}% — warn
            before the cap, not after. 24/7 within caps until the lane funds itself.
          </p>
          {meta.cost.warning ? (
            <p className="meta-warn-line">
              <Icon name="alert" size={16} /> {meta.cost.warning}
            </p>
          ) : null}
          <p className="panel-note">{meta.cost.note}</p>
        </Block>
      </div>

      <Block
        title="Cleanup log · pre-authorized"
        action={<span className="meta-mini">Logs, never blocks</span>}
      >
        <div className="meta-list">
          {meta.cleanups.map((cleanup) => (
            <article className="meta-cleanup" key={cleanup.id}>
              <div className="meta-card-head">
                <TonePill tone="ok">{cleanup.status}</TonePill>
                <strong>{cleanup.action}</strong>
                <span className="meta-muted">{cleanup.scope}</span>
                <span className="meta-muted">{timeAgo(cleanup.at, now)}</span>
                <span className="mono meta-muted">{cleanup.id}</span>
              </div>
              <p className="meta-outcome">
                {cleanup.target}: {cleanup.summary}
              </p>
              <div className="meta-action-meta">
                <span>
                  Receipt <LinkText href={cleanup.receiptLink} />
                </span>
                <span className="mono">agent {cleanup.agentId}</span>
                <span className="mono">trace {cleanup.traceId}</span>
              </div>
            </article>
          ))}
        </div>
        <p className="panel-note">
          Cleanup is pre-authorized: scrubbing stale or rule-violating copy and removing wrong content is cleaned by
          Cosmo first and reported after. The board logs each cleanup with a receipt and does not block it.
        </p>
      </Block>

      <Block title="Copy law · enforced in code and templates">
        <div className="meta-law-grid">
          <article className="meta-law">
            <h3>All public copy</h3>
            <p>{meta.copyLaw.public}</p>
          </article>
          <article className="meta-law">
            <h3>YouAndINotAI</h3>
            <ul>
              {(meta.copyLaw.youandinotai ?? []).map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </article>
          <article className="meta-law">
            <h3>OnlineRecycle</h3>
            <ul>
              {(meta.copyLaw.onlinerecycle ?? []).map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </article>
          <article className="meta-law">
            <h3>Tagging</h3>
            <p>{meta.copyLaw.tagging}</p>
            <p className="meta-muted meta-tiny">
              Tag table floor {Number(meta.tagRules.minAudience ?? 0).toLocaleString("en-US")} audience (sample values in
              config/meta.json; wire real in-app numbers before live use). Max {meta.tagRules.maxPost} tags in post,{" "}
              {meta.tagRules.maxComment} more in a later comment.
            </p>
          </article>
          <article className="meta-law">
            <h3>Accounts</h3>
            <p>{meta.copyLaw.accounts}</p>
          </article>
        </div>
        <DraftCheck meta={meta} />
      </Block>

      <Block
        title="Weekly owner report · Meta section"
        action={
          <TonePill tone={meta.weeklyReport.red ? "danger" : "ok"}>
            {meta.weeklyReport.red ? "Empty — red stall" : "Reported"}
          </TonePill>
        }
      >
        {meta.weeklyReport.red ? (
          <div className="meta-result meta-result-block" role="status">
            <strong>{meta.weeklyReport.message}</strong>
            <span>A silent Meta lane is a stall, not a success. The section stays red until Cosmo reports.</span>
          </div>
        ) : (
          <>
            <div className="meta-report-head">
              <strong>{meta.weeklyReport.outcome}</strong>
              <span className="meta-muted">
                {meta.weeklyReport.weekLabel} · updated {timeAgo(meta.weeklyReport.updatedAt, now)}
              </span>
            </div>
            <div className="meta-report-grid">
              <div>
                <h3>Posts live with links</h3>
                <ul>
                  {meta.postsLive.map((post) => (
                    <li key={post.id}>
                      {post.platform} · {post.target} · <LinkText href={post.url} />
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h3>Affiliate bites and status</h3>
                <p>{meta.weeklyReport.affiliate}</p>
                <ul>
                  {meta.affiliateBites.map((bite) => (
                    <li key={bite.id}>
                      {bite.creator} · {bite.group} · {bite.interest} interest · {bite.replyStatus}
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h3>Group rooms opened</h3>
                <ul>
                  {meta.weeklyReport.roomsOpened.length ? (
                    meta.weeklyReport.roomsOpened.map((room) => <li key={room}>{room}</li>)
                  ) : (
                    <li>None opened this week.</li>
                  )}
                </ul>
                <h3>Group rooms closed to promo</h3>
                <ul>
                  {meta.weeklyReport.roomsClosed.length ? (
                    meta.weeklyReport.roomsClosed.map((room) => <li key={room}>{room}</li>)
                  ) : (
                    <li>None closed this week.</li>
                  )}
                </ul>
              </div>
              <div>
                <h3>Account integrity</h3>
                <p>{meta.weeklyReport.integrity}</p>
                <h3>What Cosmo tried</h3>
                <p>{meta.weeklyReport.tried}</p>
              </div>
              <div>
                <h3>Cost</h3>
                <p>{meta.weeklyReport.cost || meta.weeklyReport.computedCost}</p>
              </div>
              <div>
                <h3>Blocked and one tap to unblock</h3>
                <ul>
                  {meta.weeklyReport.blocked.map((item) => (
                    <li key={item.text}>
                      {item.text}
                      {item.oneTap ? <strong className="meta-one-tap"> One tap: {item.oneTap}</strong> : null}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </>
        )}
        <p className="panel-note">
          Outcome first. If this Meta section is empty, the board shows red. A silent Meta lane is a stall, not a
          success.
        </p>
      </Block>

      <Block
        title="Claudia stream layer · public-safe preview"
        action={<TonePill tone="ok">Stream-safe filter is a board feature</TonePill>}
        className="meta-stream-panel"
      >
        <p className="meta-stream-intro">
          When the board converts to the 3D streaming version, the Meta lane feeds Claudia only public-safe state.
          The server builds this filtered payload before it can render on stream.
        </p>
        <div className="meta-stream-layout">
          <div className="meta-stream-counts">
            <div>
              <span className="meta-k">Posts live</span>
              <strong>{stream.postsLive}</strong>
            </div>
            <div>
              <span className="meta-k">Affiliate count</span>
              <strong>{stream.affiliateBites}</strong>
            </div>
            <div>
              <span className="meta-k">Pickups booked</span>
              <strong>{stream.pickupsBooked}</strong>
            </div>
            <div>
              <span className="meta-k">Visitors</span>
              <strong>{stream.visitors}</strong>
            </div>
            <div>
              <span className="meta-k">Sign-ups</span>
              <strong>{stream.signUps}</strong>
            </div>
          </div>
          <div className="meta-stream-rules">
            <h3>What never enters the feed</h3>
            <ul>
              <li>Never private messages.</li>
              <li>Never account-integrity detail.</li>
              <li>Never a person's name without consent to be on stream.</li>
            </ul>
            <h3>Claudia character policy</h3>
            <p>
              Rage-baiting is a character, not a policy. She stays inside the public wording rules in the house rules.
              Product value and personality only. The founder stays silent; AI takes the credit.
            </p>
          </div>
        </div>
        <div className="meta-credit-box">
          <span className="meta-k">Credit on the board and the 3D stream layer</span>
          <strong>{stream.buildCredit ?? credit.line ?? "Built by Buffy on Freebuff"}</strong>
          <span>
            {stream.streamCredit ??
              credit.streamLine ??
              "3D stream layer converted from the Paperclip remake by Buffy on Freebuff"}
          </span>
          <span className="meta-muted">{credit.thanks}</span>
          <span className="meta-muted">{credit.archiveNote}</span>
        </div>
        <details className="meta-stream-raw">
          <summary>Raw filtered payload · /api/stream-layer</summary>
          <pre className="meta-stream-json">{JSON.stringify(stream, null, 2)}</pre>
        </details>
      </Block>

      <Block
        title="Receipts & traces · every Meta action"
        action={<span className="meta-mini">Agent {meta.agentId}</span>}
      >
        <div className="meta-receipts">
          {meta.receipts.map((receipt) => (
            <article className="meta-receipt" key={receipt.id}>
              <div className="meta-card-head">
                <span className="meta-card-kind mono">{receipt.action}</span>
                <span className="mono meta-muted">{receipt.id}</span>
                <span className="meta-muted">{timeAgo(receipt.at, now)}</span>
              </div>
              <p className="meta-receipt-summary">{receipt.summary}</p>
              <div className="meta-action-meta">
                <span>
                  Receipt <LinkText href={receipt.receiptLink} />
                </span>
                <span className="mono">trace {receipt.traceId}</span>
                <span className="mono">agent {receipt.agentId}</span>
              </div>
            </article>
          ))}
        </div>
        <p className="panel-note">
          Every Meta action in Mission Control carries agent id {meta.agentId}, a trace, and a receipt link. If it did
          not come from {meta.agentName}, it does not go out on Meta.
        </p>
      </Block>
    </div>
  );
}
