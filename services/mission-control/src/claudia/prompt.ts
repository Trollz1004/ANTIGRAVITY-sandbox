/**
 * The vendored Claudia prompt, composed at load time.
 *
 * The copy's first line names the house source of truth. The model line is
 * added last, so every runtime can name the model that runs her, or say that
 * no model is wired, without editing the copy.
 */
export const CLAUDIA_SOURCE_LINE =
  "Source of truth: .agents/subagents/claudia/SOUL.md in Trollz1004/ANTIGRAVITY.";

export const CLAUDIA_MODEL_ID = "not wired (body-only stage; no model call)";

export function composeClaudiaPrompt(copy: string, modelId: string): string {
  const text = copy.trim();
  if (!text.startsWith(CLAUDIA_SOURCE_LINE)) {
    throw new Error("Claudia prompt copy must start with the source-of-truth line");
  }
  if (!modelId.trim()) {
    throw new Error("Claudia prompt needs a model line; pass an exact id or an explicit 'not wired' value");
  }
  return `${text}\n\nThe model running you right now is ${modelId}.`;
}
