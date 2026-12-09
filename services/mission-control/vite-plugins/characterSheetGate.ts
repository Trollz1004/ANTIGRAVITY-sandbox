import type { Plugin } from "vite";

import { verifyCharacterSheets } from "../../../scripts/lib/character-sheet.mjs";

function refusal(result: ReturnType<typeof verifyCharacterSheets>): string {
  const lines = result.blocked.map(
    (sheet) => `  ${sheet.id}: ${sheet.reasons.map((reason) => `${reason.code}: ${reason.detail}`).join("; ")}`,
  );
  return `Character sheet gate refused:\n${lines.join("\n")}`;
}

/**
 * The sheet is not a document someone runs when they remember. A build with a
 * bad sheet fails, and a dev server with a bad sheet refuses to start. While
 * the server runs, a changed sheet is re-checked and an error overlay appears
 * if it no longer mounts.
 */
export function characterSheetGate(): Plugin {
  const check = () => {
    const result = verifyCharacterSheets({});
    if (!result.ok) throw new Error(refusal(result));
    return result;
  };

  return {
    name: "character-sheet-gate",
    buildStart() {
      try {
        check();
      } catch (error) {
        this.error((error as Error).message);
      }
    },
    configureServer(server) {
      try {
        check();
      } catch (error) {
        throw new Error((error as Error).message);
      }

      const onChange = (file: string) => {
        if (!file.endsWith(".character.json") && !file.endsWith("vrm-humanoid-bones.json")) return;
        try {
          check();
        } catch (error) {
          const message = (error as Error).message;
          server.config.logger.error(message);
          server.ws.send({ type: "error", err: { message, stack: "" } });
        }
      };
      server.watcher.on("change", onChange);
      server.watcher.on("add", onChange);
    },
  };
}
