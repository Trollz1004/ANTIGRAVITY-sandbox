export const DIRECT_REPORT = "josh";

export function teamMembers(team) {
  return [...(team?.departments ?? []), ...(team?.directAgents ?? [])];
}

export function isDirectAgent(member) {
  return member?.reportsTo === DIRECT_REPORT;
}
