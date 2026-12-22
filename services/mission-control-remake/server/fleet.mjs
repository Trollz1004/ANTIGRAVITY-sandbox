import fs from "node:fs";

const ADDRESS_LIKE = [
  /\b(?:\d{1,3}\.){3}\d{1,3}\b/g,
  /\bhttps?:\/\/\S+/gi,
  new RegExp("\\b" + "local" + "host" + "\\b", "gi"),
  /\b[a-z0-9-]+(?:\.[a-z0-9-]+)+:\d{2,5}\b/gi,
  /\b(?:\d{1,3}\.){3}\d{1,3}:\d{2,5}\b/g,
];

export function sanitizeText(value) {
  let text = String(value ?? "");
  for (const pattern of ADDRESS_LIKE) text = text.replace(pattern, "[hidden]");
  return text.replace(/\s+/g, " ").trim();
}

function cleanList(list) {
  return Array.isArray(list) ? list.map(sanitizeText).filter(Boolean) : [];
}

export function summarizeFleet(map) {
  const nodes = Object.values(map.nodes ?? {}).map((node) => ({
    id: sanitizeText(node.id),
    name: sanitizeText(node.name),
    role: sanitizeText(node.role),
    harnesses: cleanList(node.harnesses),
  }));
  const services = (map.services ?? []).map((service) => ({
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

export function readFleetStatus(filePath) {
  if (!filePath) {
    return {
      configured: false,
      message: "Fleet map not set. Point FLEET_MAP_PATH at the house fleet map to show live house status.",
      updated: null,
      checked: null,
      nodes: [],
      services: [],
      counts: { nodes: 0, services: 0, running: 0, other: 0 },
    };
  }
  if (!fs.existsSync(filePath)) {
    return {
      configured: false,
      message: "Fleet map file was not found at FLEET_MAP_PATH.",
      updated: null,
      checked: null,
      nodes: [],
      services: [],
      counts: { nodes: 0, services: 0, running: 0, other: 0 },
    };
  }
  const raw = JSON.parse(fs.readFileSync(filePath, "utf8"));
  return { configured: true, message: null, ...summarizeFleet(raw) };
}
