import fs from "node:fs";

const IPV6_LIKE = /(^|[^\w:])((?:[0-9a-f]{0,4}:){2,7}[0-9a-f]{0,4})(?![\w:])/gi;
const ADDRESS_LIKE = [
  /\b[a-z][a-z0-9+.-]*:\/\/[^\s]+/gi,
  /\[[0-9a-f:.]+\](?::\d{2,5})?/gi,
  IPV6_LIKE,
  /\b(?:\d{1,3}\.){3}\d{1,3}(?::\d{2,5})?\b/g,
  /\b(?:[a-z0-9-]+\.)+[a-z0-9-]+:\d{2,5}\b/gi,
  new RegExp("\\b" + "local" + "host" + "\\b", "gi"),
];

export function sanitizeText(value) {
  let text = String(value ?? "");
  for (const pattern of ADDRESS_LIKE) {
    text = text.replace(pattern, pattern === IPV6_LIKE ? "$1[hidden]" : "[hidden]");
  }
  return text.replace(/\s+/g, " ").trim();
}

function cleanList(list) {
  return Array.isArray(list) ? list.map(sanitizeText).filter(Boolean) : [];
}

export function summarizeFleet(map) {
  const nodeSource = map.nodes && typeof map.nodes === "object" ? Object.values(map.nodes) : [];
  const nodes = nodeSource.map((node) => ({
    id: sanitizeText(node.id),
    name: sanitizeText(node.name),
    role: sanitizeText(node.role),
    harnesses: cleanList(node.harnesses),
  }));
  const services = (Array.isArray(map.services) ? map.services : []).map((service) => ({
    id: sanitizeText(service.id),
    name: sanitizeText(service.name),
    node: sanitizeText(service.node),
    status: sanitizeText(service.status),
    ownerLane: sanitizeText(service.ownerLane),
    scope: sanitizeText(service.scope),
  }));
  const running = services.filter((s) => /^running/i.test(s.status)).length;
  const safeStamp = (value) => {
    if (typeof value !== "string") return null;
    const text = value.trim();
    return /^[0-9T:.\-Z ]{4,40}$/i.test(text) ? text : null;
  };
  return {
    updated: map.updated ? sanitizeText(map.updated) : null,
    checked: safeStamp(map.checked),
    nodes,
    services,
    counts: {
      nodes: nodes.length,
      services: services.length,
      running,
      other: services.length - running,
    },
  };
}

function emptyFleet(message) {
  return {
    configured: false,
    message,
    updated: null,
    checked: null,
    nodes: [],
    services: [],
    counts: { nodes: 0, services: 0, running: 0, other: 0 },
  };
}

export function readFleetStatus(filePath) {
  if (!filePath) {
    return emptyFleet("Fleet map not set. Point FLEET_MAP_PATH at the house fleet map to show live house status.");
  }
  if (!fs.existsSync(filePath)) {
    return emptyFleet("Fleet map file was not found at FLEET_MAP_PATH.");
  }
  let raw;
  try {
    raw = JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return emptyFleet("Fleet map could not be read. Check FLEET_MAP_PATH.");
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return emptyFleet("Fleet map is not a JSON object. Check FLEET_MAP_PATH.");
  }
  return { configured: true, message: null, ...summarizeFleet(raw) };
}
