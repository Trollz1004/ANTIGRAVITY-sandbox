/**
 * Compare the vendored Claudia prompt with a house checkout.
 *
 * Line endings are normalized first: Git on Windows checks out CRLF, while the
 * vendored copy is LF, and a fresh clone must not report false drift. Content
 * differences still fail; only the line separator is ignored.
 */
export function normalizeEol(text) {
  return String(text).replace(/\r\n/g, "\n");
}

export function extractPrompt(text, markers) {
  const source = normalizeEol(text);
  const start = source.indexOf(markers.start);
  const end = source.indexOf(markers.end);
  if (start < 0 || end <= start) throw new Error("prompt markers missing");
  return source.slice(start + markers.start.length, end).trim();
}

export function compareSoul({ source, snapshot, copy, metadata }) {
  const problems = [];
  const normalizedSource = normalizeEol(source);
  const normalizedSnapshot = normalizeEol(snapshot);
  const normalizedCopy = normalizeEol(copy);

  if (normalizedSource !== normalizedSnapshot) problems.push("SOUL.source.md differs from the house file");
  if (normalizedCopy.split("\n")[0] !== metadata.sourceLine) {
    problems.push("the copy's first line does not name the source");
  }
  const body = normalizedCopy.trim().split("\n").slice(2).join("\n");
  if (body !== extractPrompt(normalizedSource, metadata.markers)) {
    problems.push("CLAUDIA-PROMPT.md differs from the house prompt block");
  }
  return problems;
}
