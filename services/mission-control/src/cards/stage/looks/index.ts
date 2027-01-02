import type { LookHandle, LookKind } from "./look.ts";

/**
 * Load only the active look. Each look lives in its own chunk, so the realistic,
 * fire and red-haired figures are not loaded or drawn unless they are shown.
 */
export async function loadLook(kind: LookKind): Promise<LookHandle> {
  if (kind === "fire") {
    const mod = await import("./fire.ts");
    return mod.createFire();
  }
  if (kind === "redhair") {
    const mod = await import("./redhair.ts");
    return mod.createRedHair();
  }
  const mod = await import("./realistic.ts");
  return await mod.createRealistic();
}
