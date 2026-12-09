import promptCopy from "./CLAUDIA-PROMPT.md?raw";
import { CLAUDIA_MODEL_ID, composeClaudiaPrompt } from "./prompt.ts";

export { CLAUDIA_MODEL_ID };

/** The vendored copy, as written to disk. */
export const CLAUDIA_SOUL_COPY = promptCopy;

/** What the workbench loads: the copy plus the model line for this stage. */
export const CLAUDIA_RUNTIME_PROMPT = composeClaudiaPrompt(promptCopy, CLAUDIA_MODEL_ID);
