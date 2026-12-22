import { useCallback, useEffect, useMemo, useState } from "react";
import { Icon } from "./icons.jsx";
import { teamMembers, isDirectAgent } from "../shared/team.mjs";
import { api } from "./api.js";
import { MetaView } from "./MetaView.jsx";
import {
  PRIORITY_LABELS,
  STATUS_LABELS,
  STATUS_TONE,
  classNames,
  formatClock,
  formatClockWithSeconds,
  formatDate,
  formatSilent,
  formatUptime,
  timeAgo,
} from "./utils.js";

const ROUTES = ["dashboard", "tasks", "team", "heartbeat", "meta", "lanes", "fleet", "stream", "settings"];

const NAV = [
  { id: "dashboard", label: "Dashboard", icon: "dashboard" },
  { id: "tasks", label: "Tasks", icon: "tasks" },
  { id: "team", label: "Team", icon: "team" },
  { id: "heartbeat", label: "Heartbeat", icon: "heartbeat" },
  { id: "meta", label: "Meta", icon: "meta" },
  { id: "lanes", label: "Lanes", icon: "lanes" },
  { id: "fleet", label: "Fleet", icon: "fleet" },
  { id: "stream", label: "Stream", icon: "stream" },
  { id: "settings", label: "Settings", icon: "settings" },
];

const PAGE_TITLES = {
  dashboard: "Dashboard",
  tasks: "Tasks",
  team: "Team",
  heartbeat: "Heartbeat",
  meta: "Meta",
  lanes: "Lanes",
  fleet: "Fleet",
  stream: "Stream",
  settings: "Settings",
};

function readRoute() {
  const raw = window.location.hash.replace(/^#\/?/, "").split("?")[0];
  return ROUTES.includes(raw) ? raw : "dashboard";
}

function initials(name) {
  const words = String(name ?? "")
    .split(/\s+/)
    .filter((w) => w && !["and", "of", "the"].includes(w.toLowerCase()));
  if (!words.length) return "MC";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

function BrandMark() {
  return (
    <span className="brand-mark" aria-hidden="true">
      <svg viewBox="0 0 132 52" focusable="false">
        <path
          className="mark-loop"
          d="M8 27c0-12 17-12 27 0s20 12 30 0 20-12 30 0 17 12 30 0"
        />
        <path
          className="mark-pulse"
          d="M4 27h24l5-11 8 22 6-15h9"
        />
        <g className="mark-heart">
          <path
            d="M66 44C52 34 44 27 44 19c0-7 5-11 11-11 4 0 8 2 11 6 3-4 7-6 11-6 6 0 11 4 11 11 0 8-8 15-22 25Z"
          />
          <text x="66" y="28" textAnchor="middle">
            you<tspan className="mark-amp">&amp;</tspan>i
          </text>
        </g>
      </svg>
    </span>
  );
}

function AgentBadge({ name }) {
  return (
    <span className="agent-badge" aria-hidden="true">
      {initials(name)}
    </span>
  );
}

function StatusPill({ status, label }) {
  const tone = STATUS_TONE[status] ?? "neutral";
  return (
    <span className={`pill pill-${tone}`}>
      <span className="pill-dot" aria-hidden="true" />
      {label ?? STATUS_LABELS[status] ?? status}
    </span>
  );
}

function HeartbeatPill({ level, silentSec }) {
  const text =
    level === "critical"
      ? `Critical · ${formatSilent(silentSec)}`
      : level === "warn"
        ? `Watch · ${formatSilent(silentSec)}`
        : `Live · ${timeAgo(new Date(Date.now() - silentSec * 1000).toISOString())}`;
  const tone = level === "critical" ? "danger" : level === "warn" ? "warn" : "ok";
  return (
    <span className={`pill pill-${tone}`}>
      <span className="pill-dot" aria-hidden="true" />
      {text}
    </span>
  );
}

function Panel({ title, action, children, className = "" }) {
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

function Sidebar({ data, route, onNewTask }) {
  const openTasks = data.tasks.filter((t) => !["done", "cancelled"].includes(t.status)).length;
  const critical = data.heartbeat.counts.critical;
  const cold = data.laneSummary.cold;
  const badges = {
    tasks: openTasks,
    heartbeat: critical || null,
    meta: data.meta?.redStallCount || null,
    lanes: cold || null,
  };
  return (
    <aside className="sidebar">
      <a className="brand" href="#/dashboard" aria-label={`${data.identity.productName} dashboard`}>
        <BrandMark />
        <span className="brand-copy">
          <span className="brand-name">{data.identity.productName}</span>
          <span className="brand-line">{data.identity.companyLine}</span>
        </span>
      </a>
      <div className="rail-rule" />
      <nav className="rail-nav" aria-label="Main">
        {NAV.map((item) => (
          <a
            key={item.id}
            href={`#/${item.id}`}
            className={classNames("nav-item", route === item.id && "active")}
            aria-current={route === item.id ? "page" : undefined}
          >
            <Icon name={item.icon} />
            <span>{item.label}</span>
            {badges[item.id] ? (
              <span className={classNames("nav-badge", (item.id === "heartbeat" || item.id === "meta") && "danger")}>
                {badges[item.id]}
              </span>
            ) : null}
          </a>
        ))}
      </nav>
      <div className="rail-spacer" />
      <div className="rail-actions">
        <button type="button" className="btn btn-primary btn-wide" onClick={onNewTask}>
          <Icon name="plus" /> New task
        </button>
      </div>
      <div className="rail-foot">
        <div className="rail-status">
          <span className="pill-dot" aria-hidden="true" />
          <div>
            <strong>Old wheel runs the queue</strong>
            <span>
              Soak {formatUptime(data.soak.uptimeSec)} / {data.soak.targetHours}h. Full day before switch.
            </span>
          </div>
        </div>
        <p className="tribute">#TeamClaudeForLife</p>
        <p className="build-credit">{data.credit?.line ?? "Built by Buffy on Freebuff"}</p>
      </div>
    </aside>
  );
}

function MobileBar({ data }) {
  return (
    <div className="mobile-bar">
      <a className="mobile-brand" href="#/dashboard" aria-label={`${data.identity.productName} dashboard`}>
        <BrandMark />
        <span>
          <strong>{data.identity.productName}</strong>
          <small>{data.identity.companyLine}</small>
        </span>
      </a>
      <span className="pill pill-live">
        <span className="pill-dot" aria-hidden="true" />
        Soak {formatUptime(data.soak.uptimeSec)}
      </span>
    </div>
  );
}

function MobileNav({ route, data, onMore }) {
  const items = NAV.filter((item) => ["dashboard", "tasks", "team", "heartbeat"].includes(item.id));
  const moreActive = ["meta", "lanes", "fleet", "stream", "settings"].includes(route);
  return (
    <nav className="mobile-nav" aria-label="Main">
      {items.map((item) => (
        <a
          key={item.id}
          href={`#/${item.id}`}
          className={classNames("mnav-item", route === item.id && "active")}
          aria-current={route === item.id ? "page" : undefined}
        >
          <Icon name={item.icon} />
          <span>{item.label}</span>
          {item.id === "heartbeat" && data.heartbeat.counts.critical > 0 ? (
            <span className="mnav-dot" aria-hidden="true" />
          ) : null}
        </a>
      ))}
      <button type="button" className={classNames("mnav-item", moreActive && "active")} onClick={onMore}>
        <Icon name="more" />
        <span>More</span>
        {data.meta?.redStallCount > 0 ? <span className="mnav-dot" aria-hidden="true" /> : null}
      </button>
    </nav>
  );
}

function TopBar({ title, probeIso, progress, onNewTask }) {
  return (
    <header className="topbar">
      <h1 className="page-title">{title}</h1>
      <div className="topbar-right">
        <span className="probe">
          <Icon name="clock" size={16} /> Probe {formatClock(probeIso)}
        </span>
        <button type="button" className="btn btn-primary topbar-new" onClick={onNewTask}>
          <Icon name="plus" /> New task
        </button>
      </div>
      <div className="scroll-line" style={{ transform: `scaleX(${progress})` }} aria-hidden="true" />
    </header>
  );
}

function TaskRow({ task, project, agent, now, onOpen }) {
  return (
    <button type="button" className="task-row" onClick={() => onOpen(task.id)}>
      <span className={`status-glyph glyph-${STATUS_TONE[task.status] ?? "neutral"}`} aria-hidden="true" />
      <span className="task-main">
        <span className="task-title">{task.title}</span>
        <span className="task-sub">
          {task.id} · {project?.name ?? "No project"} · {agent?.name ?? task.assigneeId}
          {task.lane ? ` · ${task.lane}` : ""}
        </span>
      </span>
      <span className="task-side">
        <StatusPill status={task.status} />
        <span className="task-time">{timeAgo(task.updatedAt, now)}</span>
      </span>
    </button>
  );
}

function StatTile({ label, value, sub, icon, tone = "neutral", needsYou = false, href }) {
  const inner = (
    <>
      <span className="stat-icon">
        <Icon name={icon} size={22} />
      </span>
      <span className="stat-value">{value}</span>
      <span className="stat-label">{label}</span>
      <span className={`stat-sub tone-${tone}`}>{sub}</span>
    </>
  );
  return href ? (
    <a className={classNames("card stat", needsYou && "needs-you")} href={href}>
      {inner}
    </a>
  ) : (
    <div className={classNames("card stat", needsYou && "needs-you")}>{inner}</div>
  );
}

function BarRow({ label, value, max, tone = "live", suffix = "" }) {
  const pct = value > 0 && max > 0 ? Math.max(4, Math.round((value / max) * 100)) : 0;
  return (
    <div className="bar-row">
      <span className="bar-label">{label}</span>
      <span className="bar-track" aria-hidden="true">
        <span className={`bar-fill fill-${tone}`} style={{ width: `${pct}%` }} />
      </span>
      <span className="bar-value">
        {value}
        {suffix}
      </span>
    </div>
  );
}

function StreamList({ events, data, now, limit, onOpenTask }) {
  const agents = useMemo(() => new Map(data.agents.map((a) => [a.id, a])), [data.agents]);
  const tasks = useMemo(() => new Map(data.tasks.map((t) => [t.id, t])), [data.tasks]);
  const shown = limit ? events.slice(0, limit) : events;
  return (
    <ul className="feed">
      {shown.map((ev) => {
        const task = ev.taskId ? tasks.get(ev.taskId) : null;
        return (
          <li key={ev.id} className="feed-item">
            <span className="feed-dot" aria-hidden="true" />
            <div className="feed-body">
              <button
                type="button"
                className="feed-summary"
                onClick={() => ev.taskId && onOpenTask(ev.taskId)}
                disabled={!ev.taskId}
              >
                {ev.summary}
              </button>
              <span className="feed-meta">
                {timeAgo(ev.at, now)} · {agents.get(ev.agentId)?.name ?? ev.agentId ?? "system"}
                {ev.taskId ? ` · ${ev.taskId}` : ""}
                {task ? ` · ${task.title}` : ""}
                {ev.lane ? ` · ${ev.lane}` : ""}
              </span>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function DashboardView({ data, now, onOpenTask }) {
  const projects = new Map(data.company.projects.map((p) => [p.id, p]));
  const agents = new Map(data.agents.map((a) => [a.id, a]));
  const deptOrder = new Map(teamMembers(data.team).map((d) => [d.id, d.order ?? 99]));
  const orderedAgents = [...data.agents].sort(
    (a, b) => (deptOrder.get(a.departmentId) ?? 99) - (deptOrder.get(b.departmentId) ?? 99),
  );
  const openTasks = data.tasks.filter((t) => !["done", "cancelled"].includes(t.status));
  const inProgress = data.tasks.filter((t) => t.status === "in_progress");
  const { counts } = data.heartbeat;
  const stalled = data.agents.filter((a) => a.level === "critical");

  const statusOrder = ["backlog", "todo", "in_progress", "in_review", "blocked", "done"];
  const statusCounts = statusOrder.map((s) => ({
    status: s,
    count: data.tasks.filter((t) => t.status === s).length,
  }));
  const maxStatus = Math.max(1, ...statusCounts.map((s) => s.count));
  const lanesByUse = [...data.lanes].sort((a, b) => b.runs14d - a.runs14d);
  const maxLane = Math.max(1, ...lanesByUse.map((l) => l.runs14d));
  const recentTasks = [...data.tasks].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)).slice(0, 5);

  return (
    <div className="view">
      {stalled.length > 0 ? (
        <div className="card alert needs-you" role="status">
          <span className="alert-icon">
            <Icon name="alert" />
          </span>
          <div className="alert-copy">
            <strong>
              {stalled.length} {stalled.length === 1 ? "agent is" : "agents are"} silent past 15 minutes.
            </strong>
            <span>
              {stalled.map((a) => `${a.name} (${formatSilent(a.silentSec)})`).join(", ")}. One click opens a fix
              ticket for the Engineer with the run id, error lines and closing proof. Direct agents report only to Josh
              and open no ticket.
            </span>
          </div>
          <a className="btn btn-secondary" href="#/heartbeat">
            Open heartbeat <Icon name="arrow" size={16} />
          </a>
        </div>
      ) : null}

      <section className="agents-section" aria-labelledby="agents-label">
        <h2 className="section-label" id="agents-label">
          Agents
        </h2>
        <div className="agents-row">
          {orderedAgents.map((agent) => (
            <a className="card agent-card" href="#/heartbeat" key={agent.id}>
              <div className="agent-head">
                <AgentBadge name={agent.name} />
                <div>
                  <strong>{agent.name}</strong>
                  <span>{agent.title}</span>
                </div>
              </div>
              <div className="agent-now">
                {agent.currentTaskId ? (
                  <>
                    <span className="tiny-label">On task</span>
                    <span>{agent.currentTaskId}</span>
                  </>
                ) : (
                  <span className="tiny-label">Open for assignment</span>
                )}
              </div>
              <div className="agent-foot">
                <HeartbeatPill level={agent.level} silentSec={agent.silentSec} />
                <span className="agent-lane" title={agent.surface}>
                  {agent.surface.replace(" headless", "")}
                </span>
              </div>
            </a>
          ))}
        </div>
      </section>

      <div className="stats-grid">
        <StatTile
          label="Agents enabled"
          value={data.agents.length}
          sub={`${counts.ok} live · ${counts.warn} watch · ${counts.critical} stalled`}
          icon="team"
          tone={counts.critical ? "danger" : "ok"}
          href="#/team"
        />
        <StatTile
          label="Tasks in progress"
          value={inProgress.length}
          sub={`${openTasks.length} open across ${data.company.projects.length} projects`}
          icon="tasks"
          href="#/tasks"
        />
        <StatTile
          label="Heartbeat stalls"
          value={counts.critical}
          sub={counts.critical ? "Needs a fix ticket now" : "No silent agent past 15 minutes"}
          icon="heartbeat"
          tone={counts.critical ? "danger" : "ok"}
          needsYou={counts.critical > 0}
          href="#/heartbeat"
        />
        <StatTile
          label="Cold lanes"
          value={data.laneSummary.cold}
          sub={`Cold after ${data.lanes[0]?.coldAfterDays ?? 14} days · ${data.laneSummary.warm} warm`}
          icon="lanes"
          tone={data.laneSummary.cold ? "warn" : "ok"}
          href="#/lanes"
        />
      </div>

      <div className="charts-grid">
        <Panel title="Tasks by status">
          <div className="bars">
            {statusCounts.map((s) => (
              <BarRow
                key={s.status}
                label={STATUS_LABELS[s.status]}
                value={s.count}
                max={maxStatus}
                tone={STATUS_TONE[s.status]}
              />
            ))}
          </div>
        </Panel>
        <Panel title="Lane usage · 14 days">
          <div className="bars">
            {lanesByUse.map((lane) => (
              <BarRow
                key={lane.id}
                label={lane.label}
                value={lane.runs14d}
                max={maxLane}
                tone={lane.isCold ? "danger" : "live"}
              />
            ))}
          </div>
          <p className="panel-note">
            {data.laneSummary.cold} cold of {data.laneSummary.total}.{" "}
            <a href="#/lanes">Open lanes</a>
          </p>
        </Panel>
        <Panel title="House status">
          {data.fleet.configured ? (
            <>
              <div className="fleet-mini">
                <div>
                  <strong>{data.fleet.counts.nodes}</strong>
                  <span>nodes</span>
                </div>
                <div>
                  <strong>{data.fleet.counts.services}</strong>
                  <span>services</span>
                </div>
                <div>
                  <strong>{data.fleet.counts.running}</strong>
                  <span>reported running</span>
                </div>
              </div>
              <p className="panel-note">
                Map updated {data.fleet.updated ?? "date unknown"}. Addresses are dropped before display.{" "}
                <a href="#/fleet">Open fleet</a>
              </p>
            </>
          ) : (
            <p className="panel-note">{data.fleet.message}</p>
          )}
        </Panel>
      </div>

      <a className={classNames("card meta-strip", data.meta?.redStallCount > 0 && "is-red")} href="#/meta">
        <span className="meta-strip-icon" aria-hidden="true">
          <Icon name="meta" />
        </span>
        <span className="meta-strip-copy">
          <span className="section-label">
            Meta lane · {data.meta.agentName} ({data.meta.laneName})
          </span>
          <span className="meta-strip-line">
            {data.meta.counts.postsLive} posts live · {data.meta.counts.pendingCards} one-tap card
            {data.meta.counts.pendingCards === 1 ? "" : "s"} for Josh · {data.meta.redStallCount} red stall
            {data.meta.redStallCount === 1 ? "" : "s"} · cost {data.meta.cost.percent}% of cap.{" "}
            {data.credit?.line ?? "Built by Buffy on Freebuff"}.
          </span>
        </span>
        <span className="quiet-link">
          Open Meta lane <Icon name="arrow" size={16} />
        </span>
      </a>

      <div className="two-col">
        <Panel
          title="Stream"
          action={
            <a className="quiet-link" href="#/stream">
              Open stream <Icon name="arrow" size={16} />
            </a>
          }
        >
          <StreamList events={data.stream.events} data={data} now={now} limit={5} onOpenTask={onOpenTask} />
          <p className="panel-note">
            {data.stream.filteredCount} events filtered out on the server for privacy or secrets.
          </p>
        </Panel>
        <Panel
          title="Recent tasks"
          action={
            <a className="quiet-link" href="#/tasks">
              All tasks <Icon name="arrow" size={16} />
            </a>
          }
        >
          <div className="task-list">
            {recentTasks.map((task) => (
              <TaskRow
                key={task.id}
                task={task}
                project={projects.get(task.projectId)}
                agent={agents.get(task.assigneeId)}
                now={now}
                onOpen={onOpenTask}
              />
            ))}
          </div>
        </Panel>
      </div>
    </div>
  );
}

function TasksView({ data, now, onOpenTask }) {
  const [query, setQuery] = useState("");
  const [projectId, setProjectId] = useState("all");
  const [status, setStatus] = useState("all");
  const projects = new Map(data.company.projects.map((p) => [p.id, p]));
  const agents = new Map(data.agents.map((a) => [a.id, a]));
  const q = query.trim().toLowerCase();
  const tasks = data.tasks
    .filter((t) => (projectId === "all" ? true : t.projectId === projectId))
    .filter((t) => (status === "all" ? true : t.status === status))
    .filter((t) => {
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.id.toLowerCase().includes(q) ||
        (agents.get(t.assigneeId)?.name ?? "").toLowerCase().includes(q)
      );
    })
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));

  return (
    <div className="view">
      <div className="card toolbar">
        <label className="search-field">
          <Icon name="search" size={18} />
          <span className="sr-only">Search tasks</span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search tasks, ids or agents"
          />
        </label>
        <label className="select-field">
          <span>Project</span>
          <select value={projectId} onChange={(e) => setProjectId(e.target.value)}>
            <option value="all">All projects</option>
            {data.company.projects.map((p) => (
              <option value={p.id} key={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label className="select-field">
          <span>Status</span>
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="all">All statuses</option>
            {Object.entries(STATUS_LABELS).map(([id, label]) => (
              <option value={id} key={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <span className="toolbar-count" role="status">
          {tasks.length} of {data.tasks.length} tasks
        </span>
      </div>
      <div className="card panel">
        {tasks.length === 0 ? (
          <div className="empty">
            <Icon name="tasks" size={28} />
            <p>No task matches these filters. Clear the search or choose another project.</p>
          </div>
        ) : (
          <div className="task-list">
            {tasks.map((task) => (
              <TaskRow
                key={task.id}
                task={task}
                project={projects.get(task.projectId)}
                agent={agents.get(task.assigneeId)}
                now={now}
                onOpen={onOpenTask}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function TeamView({ data, now }) {
  const { execution, pipeline, departments } = data.team;
  const directAgents = data.team.directAgents ?? [];
  const nameById = new Map(teamMembers(data.team).map((d) => [d.id, d.name]));
  const ceo = departments.find((d) => d.reportsTo === null);
  const others = departments.filter((d) => d.reportsTo !== null).sort((a, b) => a.order - b.order);
  const reportsToLabel = (id) => (!id || id === "josh" ? "Josh, the only human authority" : nameById.get(id) ?? id);
  const renderCard = (dept, wide = false) => (
    <article className={classNames("card dept-card", wide && "dept-ceo", isDirectAgent(dept) && "dept-direct")} key={dept.id}>
      <div className="dept-head">
        <AgentBadge name={dept.name} />
        <div className="dept-title">
          <h3>{dept.name}</h3>
          <p>{dept.title}</p>
        </div>
        {dept.heartbeat ? (
          <HeartbeatPill level={dept.heartbeat.level} silentSec={dept.heartbeat.silentSec} />
        ) : null}
      </div>
      <p className="dept-summary">{dept.summary}</p>
      <dl className="dept-meta">
        <div>
          <dt>Surface</dt>
          <dd>
            {dept.surface} · {dept.adapter}
            {dept.engine === "cli" ? " · engine cli" : ""}
          </dd>
        </div>
        <div>
          <dt>Model</dt>
          <dd>{dept.model}</dd>
        </div>
        <div>
          <dt>Wakes</dt>
          <dd>{dept.wakes}</dd>
        </div>
        <div>
          <dt>Reports to</dt>
          <dd>{reportsToLabel(dept.reportsTo)}</dd>
        </div>
      </dl>
      <div className="dept-foot">
        <span className="mono card-path">{dept.card}</span>
        <span className="dept-lane">{dept.lane}</span>
      </div>
    </article>
  );

  return (
    <div className="view">
      <div className="card policy-card">
        <div className="policy-head">
          <Icon name="shield" />
          <div>
            <h2 className="section-label">Team wiring</h2>
            <p>
              {data.team.structure} Every head comes from its PR 21 card. Buffy is a direct employee agent, not one of
              the ten heads.
            </p>
          </div>
        </div>
        <ul className="policy-chips">
          <li>{execution.authMode}</li>
          <li>{execution.maxConcurrentRuns} concurrent run per agent</li>
          <li>{execution.maxTurnsPerRun} turns per run</li>
          <li>Permission bypass {execution.dangerouslySkipPermissions ? "on" : "off"}</li>
          <li>Approval bypass {execution.dangerouslyBypassApprovalsAndSandbox ? "on" : "off"}</li>
          <li>{execution.enabled ? "Execution on" : "Execution paused until Josh finalizes"}</li>
        </ul>
        <p className="panel-note">
          Signed-in apps only. No provider key is stored or read. This job wires the team as records and cards; it
          starts no agent process.
        </p>
      </div>

      {directAgents.length ? (
        <section className="team-direct-section" aria-labelledby="direct-label">
          <h2 className="section-label" id="direct-label">
            Direct to Josh
          </h2>
          <p className="panel-note team-direct-note">
            Employee agents who report only to Josh. They work outside the CEO's ten departments and the six-step
            pipeline.
          </p>
          <div className="team-grid team-direct">{directAgents.map((dept) => renderCard(dept))}</div>
        </section>
      ) : null}

      <section aria-labelledby="org-label">
        <h2 className="section-label" id="org-label">
          The org
        </h2>
        <div className="org-ceo">{ceo ? renderCard(ceo, true) : null}</div>
        <div className="org-connector" aria-hidden="true" />
        <div className="team-grid">{others.map((dept) => renderCard(dept))}</div>
      </section>

      <Panel title="Pipeline · one place">
        <ol className="pipeline">
          {pipeline.map((step) => (
            <li key={step.step}>
              <span className="pipeline-num" aria-hidden="true">
                {step.step}
              </span>
              <div>
                <strong>{step.owner}</strong>
                <span>{step.text}</span>
              </div>
            </li>
          ))}
        </ol>
      </Panel>
      <p className="view-note">Heartbeat probes refresh from the board state at {formatClockWithSeconds(data.time)}.</p>
    </div>
  );
}

function HeartbeatView({ data, now, onOpenTask, onRefresh }) {
  const [busyId, setBusyId] = useState(null);
  const [messages, setMessages] = useState({});
  const tasks = new Map(data.tasks.map((t) => [t.id, t]));
  const fixTickets = data.tasks.filter((t) => t.source === "heartbeat");
  const { counts, thresholds } = data.heartbeat;

  async function handleFix(agent) {
    setBusyId(agent.id);
    setMessages((m) => ({ ...m, [agent.id]: null }));
    try {
      const res = await api.createFixTicket(agent.id);
      setMessages((m) => ({
        ...m,
        [agent.id]: {
          text: res.reused
            ? `Fix ticket ${res.ticket.id} is already open for ${agent.lastRun?.id}.`
            : `Fix ticket ${res.ticket.id} opened for run ${agent.lastRun?.id}.`,
          taskId: res.ticket.id,
        },
      }));
      await onRefresh();
    } catch (error) {
      setMessages((m) => ({ ...m, [agent.id]: { text: error.message, error: true } }));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="view">
      <div className="stats-grid stats-three">
        <StatTile label="Live" value={counts.ok} sub={`Under ${Math.round(thresholds.warnSec / 60)} min silent`} icon="check" tone="ok" />
        <StatTile
          label="Watch"
          value={counts.warn}
          sub={`Silent ${Math.round(thresholds.warnSec / 60)} to ${Math.round(thresholds.criticalSec / 60)} min`}
          icon="clock"
          tone="warn"
        />
        <StatTile
          label="Critical stalls"
          value={counts.critical}
          sub={`Silent past ${Math.round(thresholds.criticalSec / 60)} min`}
          icon="alert"
          tone="danger"
          needsYou={counts.critical > 0}
        />
      </div>

      <Panel
        title="Agent heartbeats"
        action={
          <span className="panel-note inline">
            One click opens a child fix ticket for the Engineer. Direct agents report only to Josh.
          </span>
        }
      >
        <ul className="hb-list">
          {data.agents.map((agent) => (
            <li key={agent.id} className={classNames("hb-row", `hb-${agent.level}`)}>
              <div className="hb-main">
                <AgentBadge name={agent.name} />
                <div className="hb-copy">
                  <div className="hb-name">
                    <strong>{agent.name}</strong>
                    <span>{agent.title}</span>
                  </div>
                  <div className="hb-detail">
                    Last heartbeat {timeAgo(agent.lastHeartbeatAt, now)} ({formatClock(agent.lastHeartbeatAt)})
                    {agent.currentTaskId ? (
                      <>
                        {" "}
                        · <button type="button" className="link-btn" onClick={() => onOpenTask(agent.currentTaskId)}>
                          {agent.currentTaskId} {tasks.get(agent.currentTaskId)?.title ? `· ${tasks.get(agent.currentTaskId).title}` : ""}
                        </button>
                      </>
                    ) : (
                      " · no task checked out"
                    )}
                    {agent.lastRun?.id ? ` · run ${agent.lastRun.id}` : ""}
                  </div>
                  {agent.level !== "ok" && agent.lastRun?.errors?.length ? (
                    <ul className="error-lines">
                      {agent.lastRun.errors.map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                  ) : null}
                  {messages[agent.id] ? (
                    <p className={classNames("fix-msg", messages[agent.id].error && "error")} role="status">
                      {messages[agent.id].text}{" "}
                      {messages[agent.id].taskId && !messages[agent.id].error ? (
                        <button type="button" className="link-btn" onClick={() => onOpenTask(messages[agent.id].taskId)}>
                          View ticket
                        </button>
                      ) : null}
                    </p>
                  ) : null}
                </div>
                <div className="hb-side">
                  <HeartbeatPill level={agent.level} silentSec={agent.silentSec} />
                  {isDirectAgent(agent) ? (
                    <span className="panel-note hb-direct-note">Reports only to Josh · no auto fix ticket</span>
                  ) : agent.level === "critical" ? (
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => handleFix(agent)}
                      disabled={busyId === agent.id}
                    >
                      <Icon name="plus" size={16} />
                      {busyId === agent.id ? "Opening..." : "Create fix ticket"}
                    </button>
                  ) : null}
                </div>
              </div>
            </li>
          ))}
        </ul>
      </Panel>

      <Panel title="Fix tickets">
        {fixTickets.length === 0 ? (
          <p className="panel-note">
            No fix ticket yet. Use the button on a critical stall. A ticket carries the run id, last error lines and
            the proof that closes it; a second click returns the open ticket instead of a duplicate.
          </p>
        ) : (
          <div className="task-list">
            {fixTickets.map((t) => (
              <TaskRow
                key={t.id}
                task={t}
                project={{ name: data.company.projects.find((p) => p.id === t.projectId)?.name ?? t.projectId }}
                agent={{ name: data.agents.find((a) => a.id === t.assigneeId)?.name ?? t.assigneeId }}
                now={now}
                onOpen={onOpenTask}
              />
            ))}
          </div>
        )}
      </Panel>
    </div>
  );
}

function LanesView({ data, now }) {
  const lanes = [...data.lanes].sort((a, b) => Number(a.isCold) - Number(b.isCold) || b.runs14d - a.runs14d);
  const maxRuns = Math.max(1, ...lanes.map((l) => l.runs14d));
  return (
    <div className="view">
      <div className="card policy-card">
        <div className="policy-head">
          <Icon name="lanes" />
          <div>
            <h2 className="section-label">Lane usage and cold dates</h2>
            <p>
              {data.laneSummary.warm} warm · {data.laneSummary.cold} cold. A lane turns cold after{" "}
              {data.lanes[0]?.coldAfterDays ?? 14} days with no use or no runs in the last 14 days.
            </p>
          </div>
        </div>
      </div>
      <div className="lanes-grid">
        {lanes.map((lane) => (
          <article className={classNames("card lane-card", lane.isCold && "lane-cold")} key={lane.id}>
            <div className="lane-head">
              <div>
                <h3>{lane.label}</h3>
                <p>{lane.kind}</p>
              </div>
              {lane.isCold ? (
                <span className="pill pill-danger">
                  <span className="pill-dot" aria-hidden="true" />
                  Cold {lane.daysSinceUsed != null ? `${lane.daysSinceUsed} days` : "never used"}
                </span>
              ) : (
                <span className="pill pill-ok">
                  <span className="pill-dot" aria-hidden="true" />
                  Warm
                </span>
              )}
            </div>
            <div className="lane-figure">
              <strong>{lane.runs14d}</strong>
              <span>runs in 14 days</span>
            </div>
            <div className="bar-track lane-track" aria-hidden="true">
              <span
                className={`bar-fill ${lane.isCold ? "fill-danger" : "fill-live"}`}
                style={{ width: `${lane.runs14d > 0 ? Math.max(4, Math.round((lane.runs14d / maxRuns) * 100)) : 0}%` }}
              />
            </div>
            <dl className="lane-meta">
              <div>
                <dt>Last used</dt>
                <dd>
                  {lane.lastUsedAt ? `${formatDate(lane.lastUsedAt)} · ${timeAgo(lane.lastUsedAt, now)}` : "No record"}
                </dd>
              </div>
              <div>
                <dt>Tasks touched</dt>
                <dd>{lane.tasks14d}</dd>
              </div>
              <div>
                <dt>Owners</dt>
                <dd>{lane.owners.length ? lane.owners.join(", ") : "Unassigned"}</dd>
              </div>
            </dl>
          </article>
        ))}
      </div>
    </div>
  );
}

function FleetView({ data }) {
  const fleet = data.fleet;
  return (
    <div className="view">
      <div className="card policy-card">
        <div className="policy-head">
          <Icon name="fleet" />
          <div>
            <h2 className="section-label">House status</h2>
            <p>
              Read at run time from the house fleet map (<span className="mono">ops/fleet/fleet-map.json</span>).
              Addresses, ports and connection details are dropped before the browser sees the map.
            </p>
          </div>
        </div>
        {fleet.configured ? (
          <p className="panel-note">
            Map updated {fleet.updated ?? "date unknown"}
            {fleet.checked ? ` · checked ${fleet.checked}` : ""} · {fleet.counts.running} of {fleet.counts.services}{" "}
            services reported running.
          </p>
        ) : null}
      </div>

      {!fleet.configured ? (
        <div className="card empty">
          <Icon name="fleet" size={28} />
          <p>{fleet.message}</p>
          <p className="panel-note">Set the FLEET_MAP_PATH variable to the house fleet map file, then start the server again.</p>
        </div>
      ) : (
        <>
          <section aria-labelledby="nodes-label">
            <h2 className="section-label" id="nodes-label">
              Nodes
            </h2>
            <div className="nodes-grid">
              {fleet.nodes.map((node) => (
                <article className="card node-card" key={node.id}>
                  <div className="node-head">
                    <span className="agent-badge" aria-hidden="true">
                      {initials(node.name)}
                    </span>
                    <div>
                      <h3>{node.name}</h3>
                      <p>{node.role}</p>
                    </div>
                  </div>
                  <div className="chip-row">
                    {node.harnesses.map((h) => (
                      <span className="chip" key={h}>
                        {h}
                      </span>
                    ))}
                  </div>
                </article>
              ))}
            </div>
          </section>

          <Panel title="Services">
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Service</th>
                    <th scope="col">Node</th>
                    <th scope="col">Owner lane</th>
                    <th scope="col">Scope</th>
                    <th scope="col">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {fleet.services.map((service) => (
                    <tr key={service.id}>
                      <td data-label="Service">
                        <strong>{service.name}</strong>
                      </td>
                      <td data-label="Node">{service.node}</td>
                      <td data-label="Owner lane">{service.ownerLane || "—"}</td>
                      <td data-label="Scope">{service.scope || "—"}</td>
                      <td data-label="Status">
                        <span className={classNames("pill", /^running/i.test(service.status) ? "pill-ok" : "pill-warn")}>
                          <span className="pill-dot" aria-hidden="true" />
                          {service.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        </>
      )}
    </div>
  );
}

function StreamView({ data, now, onOpenTask }) {
  const [kind, setKind] = useState("all");
  const categories = [
    { id: "all", label: "All" },
    { id: "task", label: "Task events" },
    { id: "run", label: "Runs" },
    { id: "heartbeat", label: "Heartbeat" },
    { id: "meta", label: "Meta" },
  ];
  const events = data.stream.events.filter((ev) => {
    if (kind === "all") return true;
    if (kind === "heartbeat") return ev.type.startsWith("heartbeat");
    if (kind === "run") return ev.type.startsWith("run");
    if (kind === "meta") return ev.type.startsWith("meta.");
    return ev.type.startsWith("task");
  });
  return (
    <div className="view">
      <div className="card policy-card">
        <div className="policy-head">
          <Icon name="stream" />
          <div>
            <h2 className="section-label">Stream feed</h2>
            <p>
              Task events in one feed. Filtering happens on the server: private events, secrets and personal details
              never reach the browser.
            </p>
          </div>
          <div className="stream-counts">
            <strong>{data.stream.visibleCount}</strong>
            <span>shown</span>
            <strong>{data.stream.filteredCount}</strong>
            <span>filtered</span>
          </div>
        </div>
        <div className="filter-row" role="group" aria-label="Filter stream events">
          {categories.map((c) => (
            <button
              type="button"
              key={c.id}
              className={classNames("filter-chip", kind === c.id && "active")}
              onClick={() => setKind(c.id)}
              aria-pressed={kind === c.id}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>
      <Panel title={`Events · ${events.length}`}>
        {events.length === 0 ? (
          <p className="panel-note">No public event in this filter.</p>
        ) : (
          <StreamList events={events} data={data} now={now} onOpenTask={onOpenTask} />
        )}
        <p className="panel-note">
          {data.stream.filteredCount} of {data.stream.totalCount} stored events are suppressed: private flag, private
          visibility, secret-bearing text, or personal details.
        </p>
      </Panel>
    </div>
  );
}

function SettingsView({ data, onSaved }) {
  const [productName, setProductName] = useState(data.identity.productName);
  const [companyLine, setCompanyLine] = useState(data.identity.companyLine);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);

  useEffect(() => {
    setProductName(data.identity.productName);
    setCompanyLine(data.identity.companyLine);
  }, [data.identity.productName, data.identity.companyLine]);

  const dirty = productName !== data.identity.productName || companyLine !== data.identity.companyLine;

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      const res = await api.saveIdentity({ productName, companyLine });
      await onSaved();
      setMessage({ text: `Saved. ${res.identity.productName} · ${res.identity.companyLine} is now the identity.` });
    } catch (error) {
      setMessage({ text: error.message, error: true });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="view">
      <Panel title="Identity · one setting">
        <form className="identity-form" onSubmit={handleSubmit}>
          <p className="panel-note">
            The product name and the company line are one setting. Both lines show together in the sidebar and the
            page title.
          </p>
          <label className="field">
            <span>Product name</span>
            <input
              type="text"
              value={productName}
              maxLength={60}
              onChange={(e) => {
                setProductName(e.target.value);
                if (message) setMessage(null);
              }}
              required
            />
          </label>
          <label className="field">
            <span>Company line</span>
            <input
              type="text"
              value={companyLine}
              maxLength={80}
              onChange={(e) => {
                setCompanyLine(e.target.value);
                if (message) setMessage(null);
              }}
              required
            />
          </label>
          <div className="form-actions">
            <button type="submit" className="btn btn-primary" disabled={saving || !dirty}>
              {saving ? "Saving..." : "Save identity"}
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={saving || !dirty}
              onClick={() => {
                setProductName(data.identity.productName);
                setCompanyLine(data.identity.companyLine);
                setMessage(null);
              }}
            >
              Reset
            </button>
          </div>
          {message ? (
            <p className={classNames("form-msg", message.error && "error")} role="status">
              {message.text}
            </p>
          ) : null}
          <p className="panel-note">The product name cannot include Claude. The footer tribute stays separate.</p>
        </form>
      </Panel>

      <div className="two-col">
        <Panel title="Run policy · read only">
          <dl className="dept-meta settings-meta">
            <div>
              <dt>Sign-in</dt>
              <dd>{data.team.execution.authMode}</dd>
            </div>
            <div>
              <dt>Concurrent runs</dt>
              <dd>{data.team.execution.maxConcurrentRuns} per agent</dd>
            </div>
            <div>
              <dt>Turns per run</dt>
              <dd>{data.team.execution.maxTurnsPerRun}</dd>
            </div>
            <div>
              <dt>Permission bypass</dt>
              <dd>{data.team.execution.dangerouslySkipPermissions ? "On" : "Off"}</dd>
            </div>
            <div>
              <dt>Approval and sandbox bypass</dt>
              <dd>{data.team.execution.dangerouslyBypassApprovalsAndSandbox ? "On" : "Off"}</dd>
            </div>
            <div>
              <dt>Execution</dt>
              <dd>{data.team.execution.enabled ? "On" : "Paused until Josh finalizes"}</dd>
            </div>
          </dl>
        </Panel>
        <Panel title="Soak and source">
          <dl className="dept-meta settings-meta">
            <div>
              <dt>This board</dt>
              <dd>
                Up {formatUptime(data.soak.uptimeSec)} of {data.soak.targetHours}h target
              </dd>
            </div>
            <div>
              <dt>Old wheel</dt>
              <dd>Still running the queue until the soak finishes</dd>
            </div>
            <div>
              <dt>Product name</dt>
              <dd>{data.identity.productName}</dd>
            </div>
            <div>
              <dt>Company line</dt>
              <dd>{data.identity.companyLine}</dd>
            </div>
            <div>
              <dt>Licence</dt>
              <dd>Paperclip remake under MIT terms, see NOTICE</dd>
            </div>
          </dl>
        </Panel>
        <Panel title="Build credit">
          <dl className="dept-meta settings-meta">
            <div>
              <dt>Agent</dt>
              <dd>
                {data.credit?.agent ?? "Buffy"} · {data.credit?.platform ?? "Freebuff"}
              </dd>
            </div>
            <div>
              <dt>Credit line</dt>
              <dd>{data.credit?.line ?? "Built by Buffy on Freebuff"}</dd>
            </div>
            <div>
              <dt>3D stream credit</dt>
              <dd>
                {data.credit?.streamLine ??
                  "3D stream layer converted from the Paperclip remake by Buffy on Freebuff"}
              </dd>
            </div>
            <div>
              <dt>Thanks</dt>
              <dd>{data.credit?.thanks ?? "Thanks to Freebuff for the tools and the room to build this board."}</dd>
            </div>
            <div>
              <dt>Earlier Paperclip work</dt>
              <dd>
                {data.credit?.archiveNote ?? "Buffy's earlier Paperclip work sits in the Trollz1004/ANTIGRAVITY archive."}
              </dd>
            </div>
          </dl>
        </Panel>
      </div>
    </div>
  );
}

function TaskDrawer({ task, data, now, onClose }) {
  const project = data.company.projects.find((p) => p.id === task.projectId);
  const agent = data.agents.find((a) => a.id === task.assigneeId);
  const agents = new Map(data.agents.map((a) => [a.id, a]));
  const trace = [...(task.trace ?? [])].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  return (
    <div className="drawer-layer" role="dialog" aria-modal="true" aria-label={`Task ${task.id}`}>
      <button type="button" className="drawer-backdrop" aria-label="Close task" onClick={onClose} />
      <aside className="drawer">
        <div className="drawer-head">
          <div className="drawer-id">
            <span className="mono">{task.id}</span>
            <StatusPill status={task.status} />
          </div>
          <button type="button" className="icon-btn" aria-label="Close task" onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>
        <h2 className="drawer-title">{task.title}</h2>
        {task.fixFor ? (
          <p className="fix-banner">
            Heartbeat fix for {agents.get(task.fixFor.agentId)?.name ?? task.fixFor.agentId} · run {task.fixFor.runId}
          </p>
        ) : null}
        <dl className="drawer-meta">
          <div>
            <dt>Project</dt>
            <dd>{project?.name ?? task.projectId}</dd>
          </div>
          <div>
            <dt>Assignee</dt>
            <dd>
              {agent?.name ?? task.assigneeId}
              {agent?.title ? ` · ${agent.title}` : ""}
            </dd>
          </div>
          <div>
            <dt>Lane</dt>
            <dd className="mono">{task.lane}</dd>
          </div>
          <div>
            <dt>Priority</dt>
            <dd>{PRIORITY_LABELS[task.priority] ?? task.priority}</dd>
          </div>
          <div>
            <dt>Source</dt>
            <dd>
              {task.source}
              {task.wheelTicket ? ` · ${task.wheelTicket}` : ""}
            </dd>
          </div>
          <div>
            <dt>Updated</dt>
            <dd>
              {timeAgo(task.updatedAt, now)} · {formatClock(task.updatedAt)}
            </dd>
          </div>
          <div>
            <dt>Created</dt>
            <dd>
              {formatDate(task.createdAt)} · {formatClock(task.createdAt)}
            </dd>
          </div>
          <div>
            <dt>Agent ids</dt>
            <dd className="chip-row">
              {(task.agentIds ?? [task.assigneeId]).map((id) => (
                <span className="chip mono" key={id}>
                  {id}
                </span>
              ))}
            </dd>
          </div>
        </dl>
        {task.description ? <p className="drawer-desc">{task.description}</p> : null}
        <div className="drawer-trace">
          <h3 className="section-label">Trace · {trace.length}</h3>
          <ol className="trace-list">
            {trace.map((entry, index) => (
              <li key={`${entry.at}-${index}`}>
                <span className="trace-dot" aria-hidden="true" />
                <div>
                  <p>{entry.message}</p>
                  <span className="trace-meta">
                    {agents.get(entry.agentId)?.name ?? entry.agentId} · {entry.lane} · {timeAgo(entry.at, now)} ·{" "}
                    {formatClock(entry.at)} · {entry.type}
                    {entry.runId ? ` · run ${entry.runId}` : ""}
                  </span>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </aside>
    </div>
  );
}

function NewTaskModal({ data, onClose, onCreated }) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [projectId, setProjectId] = useState(
    data.company.projects.find((p) => p.id === "prj-mission-control")?.id ?? data.company.projects[0]?.id ?? "",
  );
  const [assigneeId, setAssigneeId] = useState("agent-ceo");
  const [priority, setPriority] = useState("medium");
  const [status, setStatus] = useState("todo");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await api.createTask({ title, description, projectId, assigneeId, priority, status });
      await onCreated(res.task.id);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-layer" role="dialog" aria-modal="true" aria-label="New task">
      <button type="button" className="drawer-backdrop" aria-label="Close new task" onClick={onClose} />
      <form className="modal card" onSubmit={handleSubmit}>
        <div className="drawer-head">
          <h2 className="section-label">New task</h2>
          <button type="button" className="icon-btn" aria-label="Close new task" onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>
        <label className="field">
          <span>Title</span>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={160}
            required
            autoFocus
            placeholder="What needs doing?"
          />
        </label>
        <label className="field">
          <span>Description</span>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            maxLength={4000}
            placeholder="Proof that closes it, links, or the next owner."
          />
        </label>
        <div className="form-grid">
          <label className="field">
            <span>Project</span>
            <select value={projectId} onChange={(e) => setProjectId(e.target.value)}>
              {data.company.projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Assignee</span>
            <select value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)}>
              {teamMembers(data.team).map((d) => (
                <option key={d.id} value={`agent-${d.id}`}>
                  {d.name} · {d.title}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Priority</span>
            <select value={priority} onChange={(e) => setPriority(e.target.value)}>
              {Object.entries(PRIORITY_LABELS).map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Status</span>
            <select value={status} onChange={(e) => setStatus(e.target.value)}>
              {Object.entries(STATUS_LABELS).map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>
        {error ? (
          <p className="form-msg error" role="alert">
            {error}
          </p>
        ) : null}
        <div className="form-actions">
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? "Creating..." : "Create task"}
          </button>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}

function MoreSheet({ onClose }) {
  const links = NAV.filter((item) => ["meta", "lanes", "fleet", "stream", "settings"].includes(item.id));
  return (
    <div className="modal-layer" role="dialog" aria-modal="true" aria-label="More sections">
      <button type="button" className="drawer-backdrop" aria-label="Close menu" onClick={onClose} />
      <div className="sheet card">
        <div className="drawer-head">
          <h2 className="section-label">More</h2>
          <button type="button" className="icon-btn" aria-label="Close menu" onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>
        <nav className="sheet-nav" aria-label="More sections">
          {links.map((item) => (
            <a key={item.id} href={`#/${item.id}`} className="sheet-link" onClick={onClose}>
              <Icon name={item.icon} />
              <span>{item.label}</span>
            </a>
          ))}
        </nav>
        <p className="tribute">#TeamClaudeForLife</p>
        <p className="build-credit">Built by Buffy on Freebuff</p>
      </div>
    </div>
  );
}

export default function App() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [route, setRoute] = useState(readRoute());
  const [selectedTaskId, setSelectedTaskId] = useState(null);
  const [newTaskOpen, setNewTaskOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [progress, setProgress] = useState(0);
  const [now, setNow] = useState(Date.now());

  const refresh = useCallback(async () => {
    try {
      const next = await api.state();
      setData(next);
      setNow(Date.parse(next.time) || Date.now());
      setError(null);
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, 20_000);
    return () => clearInterval(timer);
  }, [refresh]);

  useEffect(() => {
    const onHash = () => {
      setRoute(readRoute());
      setMoreOpen(false);
      setNewTaskOpen(false);
      setSelectedTaskId(null);
      window.scrollTo({ top: 0, behavior: "instant" });
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    if (!data) return;
    document.title = `${data.identity.productName} · ${data.identity.companyLine}`;
  }, [data]);

  useEffect(() => {
    const onScroll = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      setProgress(max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [data, route]);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key !== "Escape") return;
      if (selectedTaskId) setSelectedTaskId(null);
      else if (newTaskOpen) setNewTaskOpen(false);
      else if (moreOpen) setMoreOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedTaskId, newTaskOpen, moreOpen]);

  const selectedTask = useMemo(
    () => (data && selectedTaskId ? data.tasks.find((t) => t.id === selectedTaskId) : null),
    [data, selectedTaskId],
  );

  if (!data) {
    return (
      <div className="splash">
        <div className="ground" aria-hidden="true" />
        <div className="splash-card">
          <BrandMark />
          <p>{error ? `Could not load the board: ${error}` : "Loading Mission Control..."}</p>
          <p className="build-credit">Built by Buffy on Freebuff</p>
          {error ? (
            <button type="button" className="btn btn-primary" onClick={refresh}>
              Try again
            </button>
          ) : null}
        </div>
      </div>
    );
  }

  const handleCreated = async (taskId) => {
    setNewTaskOpen(false);
    await refresh();
    setSelectedTaskId(taskId);
  };

  return (
    <div className="app">
      <div className="ground" aria-hidden="true" />
      <a className="skip-link" href="#main">
        Skip to main content
      </a>
      <Sidebar data={data} route={route} onNewTask={() => setNewTaskOpen(true)} />
      <div className="shell">
        <MobileBar data={data} />
        <TopBar title={PAGE_TITLES[route]} probeIso={data.time} progress={progress} onNewTask={() => setNewTaskOpen(true)} />
        <main id="main" className="main" key={route}>
          {route === "dashboard" ? <DashboardView data={data} now={now} onOpenTask={setSelectedTaskId} /> : null}
          {route === "tasks" ? <TasksView data={data} now={now} onOpenTask={setSelectedTaskId} /> : null}
          {route === "team" ? <TeamView data={data} now={now} /> : null}
          {route === "heartbeat" ? (
            <HeartbeatView data={data} now={now} onOpenTask={setSelectedTaskId} onRefresh={refresh} />
          ) : null}
          {route === "meta" ? <MetaView data={data} now={now} onRefresh={refresh} /> : null}
          {route === "lanes" ? <LanesView data={data} now={now} /> : null}
          {route === "fleet" ? <FleetView data={data} /> : null}
          {route === "stream" ? <StreamView data={data} now={now} onOpenTask={setSelectedTaskId} /> : null}
          {route === "settings" ? <SettingsView data={data} onSaved={refresh} /> : null}
        </main>
        <footer className="page-foot">
          <span>
            {data.identity.productName} · {data.identity.companyLine}
          </span>
          <span>
            Board time {formatClockWithSeconds(data.time)} · {data.lanes.length} lanes · {data.agents.length} agents
          </span>
          <span className="foot-credit">{data.credit?.line ?? "Built by Buffy on Freebuff"}</span>
        </footer>
      </div>
      <MobileNav route={route} data={data} onMore={() => setMoreOpen(true)} />
      {selectedTask ? <TaskDrawer task={selectedTask} data={data} now={now} onClose={() => setSelectedTaskId(null)} /> : null}
      {newTaskOpen ? <NewTaskModal data={data} onClose={() => setNewTaskOpen(false)} onCreated={handleCreated} /> : null}
      {moreOpen ? <MoreSheet onClose={() => setMoreOpen(false)} /> : null}
    </div>
  );
}
