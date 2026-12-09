/**
 * rosterLoader — zero-bloat role selection policy for the Hermes router.
 *
 * Enforces, per task:
 *   - at most 1 primary role
 *   - at most 2 companion skills
 *   - no excluded game engine (Unity / Unreal / Godot / Roblox / visionOS)
 *   - no path that crosses the SFW / mission-scope boundary
 *
 * The loader is pure: it takes the parsed roster index so the same rules run in
 * Node tests and in the Mission Control browser workbench.
 */

export interface RosterPolicy {
  maxPrimaryRoles: number;
  maxPrimaryRolesPerTask: number;
  maxCompanionSkills: number;
  blockedEngines: string[];
  blockedSources?: string[];
  blockedPathSegments?: string[];
}

export interface RosterRole {
  id: string;
  division: string;
  path: string;
  capability: string;
}

export interface RosterIndex {
  version: number;
  source?: { repo: string; commit: string; license: string };
  policy: RosterPolicy;
  roles: RosterRole[];
}

export interface Selection {
  primary: string[];
  companions: string[];
}

export interface PolicyError {
  code: PolicyErrorCode;
  message: string;
  offenders: string[];
}

export type PolicyErrorCode =
  | "NO_PRIMARY"
  | "TOO_MANY_PRIMARY"
  | "TOO_MANY_COMPANIONS"
  | "DUPLICATE_ROLE"
  | "UNKNOWN_ROLE"
  | "BLOCKED_ENGINE"
  | "BLOCKED_SOURCE"
  | "BLOCKED_PATH";

export interface ValidationResult {
  ok: boolean;
  errors: PolicyError[];
  primary: RosterRole | null;
  companions: RosterRole[];
  /** Exact files to load: primary first, then companions. */
  files: string[];
}

export const DEFAULT_MAX_PRIMARY = 1;
export const DEFAULT_MAX_COMPANIONS = 2;

/** Normalise for matching: lowercase, collapse separators. */
function norm(value: string): string {
  return value.toLowerCase().replace(/[_\s]+/g, "-");
}

export function loadRoster(index: RosterIndex): RosterIndex {
  if (!index || typeof index !== "object") throw new Error("roster index is not an object");
  if (!Array.isArray(index.roles) || index.roles.length === 0) {
    throw new Error("roster index has no roles");
  }
  if (!index.policy || typeof index.policy !== "object") throw new Error("roster index has no policy");

  const seen = new Set<string>();
  for (const role of index.roles) {
    if (!role.id || !role.path) throw new Error(`role is missing id or path: ${JSON.stringify(role)}`);
    if (seen.has(role.id)) throw new Error(`duplicate role id: ${role.id}`);
    if (!role.path.endsWith(".md")) throw new Error(`role path is not markdown: ${role.path}`);
    seen.add(role.id);
  }

  return {
    ...index,
    policy: {
      maxPrimaryRoles: index.policy.maxPrimaryRoles ?? DEFAULT_MAX_PRIMARY,
      maxPrimaryRolesPerTask: index.policy.maxPrimaryRolesPerTask ?? DEFAULT_MAX_PRIMARY,
      maxCompanionSkills: index.policy.maxCompanionSkills ?? DEFAULT_MAX_COMPANIONS,
      blockedEngines: [...(index.policy.blockedEngines ?? [])],
      blockedSources: [...(index.policy.blockedSources ?? [])],
      blockedPathSegments: [...(index.policy.blockedPathSegments ?? [])],
    },
    roles: index.roles.map((role) => ({ ...role })),
  };
}

/** True when the token names an excluded game engine or a blocklisted source. */
export function isBlockedToken(index: RosterIndex, token: string): boolean {
  const needle = norm(token);
  const blocked = [...(index.policy.blockedEngines ?? []), ...(index.policy.blockedSources ?? [])];
  return blocked.some((entry) => {
    const blockedToken = norm(entry);
    return needle === blockedToken || needle.includes(blockedToken);
  });
}

/** True when a path crosses the SFW / mission-scope boundary. */
export function isBlockedPath(index: RosterIndex, path: string): boolean {
  const needle = path.toLowerCase();
  return (index.policy.blockedPathSegments ?? []).some((segment) => needle.includes(segment.toLowerCase()));
}

export function findRole(index: RosterIndex, id: string): RosterRole | undefined {
  const needle = norm(id);
  return index.roles.find((role) => norm(role.id) === needle);
}

/**
 * Validate one task selection. Order of checks is deterministic so the UI can
 * show the same rejection the router would raise.
 */
export function validateSelection(index: RosterIndex, selection: Selection): ValidationResult {
  const roster = loadRoster(index);
  const errors: PolicyError[] = [];
  const maxPrimary = roster.policy.maxPrimaryRolesPerTask ?? DEFAULT_MAX_PRIMARY;
  const maxCompanions = roster.policy.maxCompanionSkills ?? DEFAULT_MAX_COMPANIONS;

  const primaryIds = selection.primary ?? [];
  const companionIds = selection.companions ?? [];

  if (primaryIds.length === 0) {
    errors.push({ code: "NO_PRIMARY", message: "A task needs exactly one primary role.", offenders: [] });
  }
  if (primaryIds.length > maxPrimary) {
    errors.push({
      code: "TOO_MANY_PRIMARY",
      message: `Max ${maxPrimary} primary role per task; got ${primaryIds.length}.`,
      offenders: primaryIds.slice(maxPrimary),
    });
  }
  if (companionIds.length > maxCompanions) {
    errors.push({
      code: "TOO_MANY_COMPANIONS",
      message: `Max ${maxCompanions} companion skills per task; got ${companionIds.length}.`,
      offenders: companionIds.slice(maxCompanions),
    });
  }

  const overlap = primaryIds.filter((id) => companionIds.some((c) => norm(c) === norm(id)));
  if (overlap.length > 0) {
    errors.push({ code: "DUPLICATE_ROLE", message: "A role cannot be primary and companion.", offenders: overlap });
  }

  const resolvedPrimary: RosterRole[] = [];
  const resolvedCompanions: RosterRole[] = [];
  const unknown: string[] = [];
  const blocked: string[] = [];
  const blockedPaths: string[] = [];

  for (const [bucket, ids] of [
    ["primary", primaryIds],
    ["companion", companionIds],
  ] as const) {
    for (const id of ids) {
      if (isBlockedToken(roster, id)) {
        blocked.push(id);
        continue;
      }
      const role = findRole(roster, id);
      if (!role) {
        unknown.push(id);
        continue;
      }
      if (isBlockedPath(roster, role.path) || isBlockedPath(roster, role.id)) {
        blockedPaths.push(role.path);
        continue;
      }
      (bucket === "primary" ? resolvedPrimary : resolvedCompanions).push(role);
    }
  }

  if (blocked.length > 0) {
    errors.push({
      code: "BLOCKED_ENGINE",
      message: "Excluded engine or blocklisted source in selection.",
      offenders: blocked,
    });
  }
  if (blockedPaths.length > 0) {
    errors.push({
      code: "BLOCKED_PATH",
      message: "Selection crosses the SFW / mission-scope boundary.",
      offenders: blockedPaths,
    });
  }
  if (unknown.length > 0) {
    errors.push({ code: "UNKNOWN_ROLE", message: "Not in the verified roster.", offenders: unknown });
  }

  const files = [...resolvedPrimary.slice(0, maxPrimary), ...resolvedCompanions.slice(0, maxCompanions)].map(
    (role) => role.path,
  );

  return {
    ok: errors.length === 0,
    errors,
    primary: resolvedPrimary[0] ?? null,
    companions: resolvedCompanions.slice(0, maxCompanions),
    files,
  };
}
