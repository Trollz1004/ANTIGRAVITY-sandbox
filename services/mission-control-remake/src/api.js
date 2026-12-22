async function request(path, options = {}) {
  const res = await fetch(path, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options.headers ?? {}) },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status}).`);
  return data;
}

export const api = {
  state: () => request("/api/state"),
  createTask: (payload) => request("/api/tasks", { method: "POST", body: JSON.stringify(payload) }),
  addTrace: (taskId, payload) =>
    request(`/api/tasks/${encodeURIComponent(taskId)}/trace`, { method: "POST", body: JSON.stringify(payload) }),
  createFixTicket: (agentId) =>
    request("/api/heartbeat/fix", { method: "POST", body: JSON.stringify({ agentId }) }),
  saveIdentity: (identity) =>
    request("/api/settings/identity", { method: "PUT", body: JSON.stringify(identity) }),
  heartbeat: (agentId) =>
    request("/api/heartbeat", { method: "POST", body: JSON.stringify({ agentId }) }),
};
