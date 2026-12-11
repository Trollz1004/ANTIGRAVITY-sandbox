/**
 * studio-glb — the contract between the Blender export and the studio.
 *
 * A character GLB may mount only when its manifest names a source and a
 * permissive license, its SHA-256 matches the bytes, every level of detail
 * stays inside its triangle budget, every joint uses a VRM humanoid bone name,
 * and the Khronos validator reports zero errors.
 *
 * Nothing here loads a model into a renderer. It answers one question: is this
 * export game-ready enough to mount?
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import { dirname, isAbsolute, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { NodeIO } from "@gltf-transform/core";
import validator from "gltf-validator";

import { isKnownLicense } from "./character-sheet.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
export const ROOT = resolve(HERE, "../..");
export const STUDIO_DIR = resolve(ROOT, "assets/studio/mannequin");
export const MANIFEST_PATH = resolve(STUDIO_DIR, "manifest.json");
export const MAX_ASSET_BYTES = 5 * 1024 * 1024;
export const SCHEMA_VERSION = 1;

const boneFile = JSON.parse(
  readFileSync(resolve(ROOT, "services/mission-control/src/characters/vrm-humanoid-bones.json"), "utf8"),
);
export const CORE_BONES = boneFile.core;
export const VRM_BONES = new Set([...boneFile.core, ...boneFile.optional]);
export const REQUIRED_EXPRESSIONS = ["blink", "happy", "aa"];
export const LOD_BUDGETS = [20000, 8000, 2000];

const SHA256_RE = /^[a-f0-9]{64}$/i;

export const REASON = {
  INVALID_MANIFEST: "INVALID_MANIFEST",
  UNSUPPORTED_SCHEMA_VERSION: "UNSUPPORTED_SCHEMA_VERSION",
  WRONG_KIND: "WRONG_KIND",
  RIG_NOT_VRM: "RIG_NOT_VRM",
  UNKNOWN_BONE: "UNKNOWN_BONE",
  MISSING_CORE_BONE: "MISSING_CORE_BONE",
  MISSING_EXPRESSION: "MISSING_EXPRESSION",
  WRONG_LOD_COUNT: "WRONG_LOD_COUNT",
  MISSING_PATH: "MISSING_PATH",
  OUT_OF_ROOT: "OUT_OF_ROOT",
  MISSING_FILE: "MISSING_FILE",
  MISSING_SHA256: "MISSING_SHA256",
  SHA_MISMATCH: "SHA_MISMATCH",
  MISSING_LICENSE: "MISSING_LICENSE",
  UNKNOWN_LICENSE: "UNKNOWN_LICENSE",
  MISSING_SOURCE: "MISSING_SOURCE",
  MISSING_OUTFIT: "MISSING_OUTFIT",
  ASSET_TOO_LARGE: "ASSET_TOO_LARGE",
  BYTES_MISMATCH: "BYTES_MISMATCH",
  INVALID_TRIANGLES: "INVALID_TRIANGLES",
  INVALID_BUDGET: "INVALID_BUDGET",
  BUDGET_EXCEEDED: "BUDGET_EXCEEDED",
  BUDGET_ABOVE_CEILING: "BUDGET_ABOVE_CEILING",
  LOD_NOT_DESCENDING: "LOD_NOT_DESCENDING",
  INVALID_GLB: "INVALID_GLB",
  NO_SKIN: "NO_SKIN",
  NO_JOINTS: "NO_JOINTS",
  UNWEIGHTED_VERTEX: "UNWEIGHTED_VERTEX",
  NO_MATERIALS: "NO_MATERIALS",
  MISSING_MORPH: "MISSING_MORPH",
};

export function sha256File(path) {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

/** Manifest asset paths are repository-relative. */
export function assetPath(asset) {
  return resolve(ROOT, asset.path);
}

function insideRoot(path) {
  if (typeof path !== "string" || isAbsolute(path)) return null;
  const target = resolve(ROOT, path);
  const rel = relative(ROOT, target);
  if (rel.startsWith("..") || isAbsolute(rel)) return null;
  return target;
}

/** Count rendered triangles from the index buffer, or positions when unindexed. */
export function countTriangles(document) {
  let triangles = 0;
  for (const mesh of document.getRoot().listMeshes()) {
    for (const primitive of mesh.listPrimitives()) {
      const indices = primitive.getIndices();
      const positions = primitive.getAttribute("POSITION");
      const vertices = indices ? indices.getCount() : positions ? positions.getCount() : 0;
      const mode = primitive.getMode();
      if (mode === 5 || mode === 6) {
        // A triangle strip or fan has one triangle fewer than its vertex count.
        triangles += Math.max(vertices - 2, 0);
      } else if (mode === 4) {
        triangles += Math.floor(vertices / 3);
      }
    }
  }
  return triangles;
}

/** A structural summary that a round trip must preserve. */
export function summarizeDocument(document) {
  const root = document.getRoot();
  const joints = new Set();
  for (const skin of root.listSkins()) {
    for (const joint of skin.listJoints()) joints.add(joint.getName());
  }
  const materials = [...new Set(root.listMaterials().map((material) => material.getName()).filter(Boolean))].sort();
  const materialColors = {};
  for (const material of root.listMaterials()) {
    const name = material.getName();
    if (!name) continue;
    const [r, g, b] = material.getBaseColorFactor();
    materialColors[name] = [r, g, b]
      .map((value) => Math.round(value * 255).toString(16).padStart(2, "0"))
      .join("");
  }
  const morphTargets = new Set();
  const morphDeltas = {};
  let weighted = true;
  for (const mesh of root.listMeshes()) {
    const names = mesh.getExtras()?.targetNames;
    if (Array.isArray(names)) for (const name of names) morphTargets.add(name);
    for (const primitive of mesh.listPrimitives()) {
      const targets = primitive.listTargets();
      if (targets.length > 0 && !Array.isArray(names)) {
        for (let index = 0; index < targets.length; index += 1) {
          morphTargets.add(`target-${index}`);
        }
      }
      targets.forEach((target, index) => {
        const position = target.getAttribute("POSITION");
        if (!position) return;
        const name = Array.isArray(names) ? names[index] : `target-${index}`;
        const element = [0, 0, 0];
        let moved = 0;
        for (let vertex = 0; vertex < position.getCount(); vertex += 1) {
          position.getElement(vertex, element);
          if (Math.abs(element[0]) + Math.abs(element[1]) + Math.abs(element[2]) > 1e-6) moved += 1;
        }
        morphDeltas[name] = (morphDeltas[name] ?? 0) + moved;
      });
      if (!primitive.getAttribute("JOINTS_0") || !primitive.getAttribute("WEIGHTS_0")) {
        weighted = false;
        continue;
      }
      const weights = primitive.getAttribute("WEIGHTS_0");
      const element = [0, 0, 0, 0];
      for (let vertex = 0; vertex < weights.getCount(); vertex += 1) {
        weights.getElement(vertex, element);
        const sum = element.reduce((total, value) => total + value, 0);
        if (Math.abs(sum - 1) > 0.01) {
          weighted = false;
          break;
        }
      }
    }
  }
  return {
    joints: [...joints].sort(),
    materials,
    materialColors,
    morphTargets: [...morphTargets].sort(),
    morphDeltas,
    triangles: countTriangles(document),
    weighted,
  };
}

/** Every difference that breaks a round trip. Empty means preserved. */
export function compareSummaries(before, after) {
  const problems = [];
  const missingJoints = before.joints.filter((joint) => !after.joints.includes(joint));
  const extraJoints = after.joints.filter((joint) => !before.joints.includes(joint));
  if (missingJoints.length) problems.push(`joints lost: ${missingJoints.join(", ")}`);
  if (extraJoints.length) problems.push(`joints added: ${extraJoints.join(", ")}`);
  const missingMaterials = before.materials.filter((name) => !after.materials.includes(name));
  const extraMaterials = after.materials.filter((name) => !before.materials.includes(name));
  if (missingMaterials.length) problems.push(`materials lost: ${missingMaterials.join(", ")}`);
  if (extraMaterials.length) problems.push(`materials added: ${extraMaterials.join(", ")}`);
  const missingMorphs = before.morphTargets.filter((name) => !after.morphTargets.includes(name));
  if (missingMorphs.length) problems.push(`expressions lost: ${missingMorphs.join(", ")}`);
  for (const [name, color] of Object.entries(before.materialColors ?? {})) {
    if (after.materialColors?.[name] !== color) {
      problems.push(`material ${name} color changed: ${color} -> ${after.materialColors?.[name] ?? "missing"}`);
    }
  }
  for (const [name, moved] of Object.entries(before.morphDeltas ?? {})) {
    if ((after.morphDeltas?.[name] ?? 0) !== moved) {
      problems.push(`expression ${name} deltas changed: ${moved} -> ${after.morphDeltas?.[name] ?? 0}`);
    }
  }
  if (before.triangles !== after.triangles) {
    problems.push(`triangle count changed: ${before.triangles} -> ${after.triangles}`);
  }
  return problems;
}

/**
 * Check the manifest without reading the GLBs. The gate calls this first so a
 * missing hash or a bad license stops before any file is parsed.
 */
export function checkManifest(manifest) {
  const problems = [];
  const add = (code, detail) => problems.push({ code, detail });

  if (!manifest || typeof manifest !== "object" || Array.isArray(manifest)) {
    add(REASON.INVALID_MANIFEST, "manifest is not an object");
    return problems;
  }
  if (manifest.schemaVersion !== SCHEMA_VERSION) {
    add(REASON.UNSUPPORTED_SCHEMA_VERSION, `schemaVersion must be ${SCHEMA_VERSION}`);
  }
  if (manifest.kind !== "studio-rig-fixture") {
    add(REASON.WRONG_KIND, `kind must be "studio-rig-fixture", got ${JSON.stringify(manifest.kind)}`);
  }
  for (const slot of ["top", "bottom", "feet"]) {
    if (!manifest.outfit || typeof manifest.outfit[slot] !== "string" || manifest.outfit[slot].trim() === "") {
      add(REASON.MISSING_OUTFIT, `outfit slot "${slot}" must carry a garment`);
    }
  }
  if (manifest.rig?.standard !== "vrm-humanoid") {
    add(REASON.RIG_NOT_VRM, 'rig.standard must be "vrm-humanoid"');
  }
  const bones = Array.isArray(manifest.rig?.bones) ? manifest.rig.bones : [];
  for (const bone of bones) {
    if (!VRM_BONES.has(bone)) add(REASON.UNKNOWN_BONE, `"${bone}" is not a VRM humanoid bone`);
  }
  for (const bone of CORE_BONES) {
    if (!bones.includes(bone)) add(REASON.MISSING_CORE_BONE, `core bone "${bone}" is missing`);
  }
  const expressions = Array.isArray(manifest.rig?.expressions) ? manifest.rig.expressions : [];
  for (const expression of REQUIRED_EXPRESSIONS) {
    if (!expressions.includes(expression)) add(REASON.MISSING_EXPRESSION, `expression "${expression}" is missing`);
  }

  const assets = Array.isArray(manifest.assets) ? manifest.assets : [];
  if (assets.length !== 3) add(REASON.WRONG_LOD_COUNT, `expected 3 levels of detail, got ${assets.length}`);
  const lods = assets.map((asset) => asset?.lod);
  for (const lod of [0, 1, 2]) {
    if (!lods.includes(lod)) add(REASON.WRONG_LOD_COUNT, `level of detail ${lod} is missing`);
  }

  const seen = new Set();
  for (const asset of assets) {
    const id = asset?.id ?? "(unnamed)";
    if (typeof asset?.id !== "string" || asset.id.length === 0) {
      add(REASON.INVALID_MANIFEST, "an asset has no id");
    } else if (seen.has(asset.id)) {
      add(REASON.INVALID_MANIFEST, `asset id "${asset.id}" appears twice`);
    }
    seen.add(asset?.id);

    if (typeof asset?.license !== "string" || asset.license.trim() === "") {
      add(REASON.MISSING_LICENSE, `asset ${id} has no license`);
    } else if (!isKnownLicense(asset.license)) {
      add(REASON.UNKNOWN_LICENSE, `asset ${id} license "${asset.license}" is not permissive`);
    }
    if (typeof asset?.source !== "string" || asset.source.trim() === "") {
      add(REASON.MISSING_SOURCE, `asset ${id} has no source`);
    }
    if (typeof asset?.sha256 !== "string" || !SHA256_RE.test(asset.sha256)) {
      add(REASON.MISSING_SHA256, `asset ${id} has no 64-hex SHA-256`);
    }
    if (!Number.isInteger(asset?.triangles) || asset.triangles <= 0) {
      add(REASON.INVALID_TRIANGLES, `asset ${id} has no positive triangle count`);
    }
    const ceiling = Number.isInteger(asset?.lod) ? LOD_BUDGETS[asset.lod] : undefined;
    const budget = Number.isInteger(asset?.budget) ? asset.budget : ceiling;
    if (!Number.isInteger(budget) || budget <= 0) {
      add(REASON.INVALID_BUDGET, `asset ${id} has no positive triangle budget`);
    } else if (Number.isInteger(ceiling) && budget > ceiling) {
      add(
        REASON.BUDGET_ABOVE_CEILING,
        `asset ${id} budget ${budget} is above the LOD${asset.lod} class ceiling ${ceiling}`,
      );
    } else if (Number.isInteger(asset?.triangles) && asset.triangles > budget) {
      add(REASON.BUDGET_EXCEEDED, `asset ${id} has ${asset.triangles} triangles, budget ${budget}`);
    }
    if (Number.isInteger(asset?.bytes) && asset.bytes > MAX_ASSET_BYTES) {
      add(REASON.ASSET_TOO_LARGE, `asset ${id} is ${asset.bytes} bytes, limit ${MAX_ASSET_BYTES}`);
    }
    if (typeof asset?.path !== "string" || asset.path.length === 0) {
      add(REASON.MISSING_PATH, `asset ${id} has no path`);
      continue;
    }
    const target = insideRoot(asset.path);
    if (!target) {
      add(REASON.OUT_OF_ROOT, `asset ${id} path escapes the repository`);
      continue;
    }
    if (!existsSync(target)) {
      add(REASON.MISSING_FILE, `asset ${id} expected file at ${asset.path}`);
      continue;
    }
    const stats = statSync(target);
    if (!stats.isFile()) {
      add(REASON.INVALID_MANIFEST, `asset ${id} is not a regular file`);
      continue;
    }
    if (stats.size > MAX_ASSET_BYTES) {
      add(REASON.ASSET_TOO_LARGE, `asset ${id} is ${stats.size} bytes, limit ${MAX_ASSET_BYTES}`);
    }
    if (Number.isInteger(asset.bytes) && asset.bytes !== stats.size) {
      add(REASON.BYTES_MISMATCH, `asset ${id} manifest says ${asset.bytes} bytes, file is ${stats.size}`);
    }
    try {
      const realTarget = realpathSync(target);
      const realRoot = realpathSync(ROOT);
      const realRel = relative(realRoot, realTarget);
      if (realRel.startsWith("..") || isAbsolute(realRel)) {
        add(REASON.OUT_OF_ROOT, `asset ${id} resolves outside the repository`);
        continue;
      }
    } catch (error) {
      add(REASON.INVALID_MANIFEST, `asset ${id} cannot be resolved: ${error.message}`);
      continue;
    }
    if (typeof asset.sha256 === "string" && SHA256_RE.test(asset.sha256)) {
      const actual = sha256File(target);
      if (actual !== asset.sha256.toLowerCase()) {
        add(REASON.SHA_MISMATCH, `asset ${id} expected ${asset.sha256}, got ${actual}`);
      }
    }
  }

  const ordered = [...assets].sort((a, b) => (a?.lod ?? 0) - (b?.lod ?? 0));
  for (let index = 1; index < ordered.length; index += 1) {
    const previous = ordered[index - 1];
    const current = ordered[index];
    if (Number.isInteger(previous?.triangles) && Number.isInteger(current?.triangles) && current.triangles >= previous.triangles) {
      add(
        REASON.LOD_NOT_DESCENDING,
        `LOD${current.lod} has ${current.triangles} triangles, not fewer than LOD${previous.lod} (${previous.triangles})`,
      );
    }
  }

  return problems;
}

/** Read one GLB and check the parts a renderer relies on. */
export async function inspectGlb(path) {
  const io = new NodeIO();
  const document = await io.read(path);
  const summary = summarizeDocument(document);
  const problems = [];
  const add = (code, detail) => problems.push({ code, detail });

  if (document.getRoot().listSkins().length === 0) add(REASON.NO_SKIN, "no skin");
  if (summary.joints.length === 0) add(REASON.NO_JOINTS, "no joints");
  for (const joint of summary.joints) {
    if (!VRM_BONES.has(joint)) add(REASON.UNKNOWN_BONE, `"${joint}" is not a VRM humanoid bone`);
  }
  for (const bone of CORE_BONES) {
    if (!summary.joints.includes(bone)) add(REASON.MISSING_CORE_BONE, `core bone "${bone}" is missing from the skin`);
  }
  if (summary.materials.length === 0) add(REASON.NO_MATERIALS, "no materials");
  if (!summary.weighted) add(REASON.UNWEIGHTED_VERTEX, "a vertex has no normalized skin weights");

  return { summary, problems, document };
}

/** Validate one GLB with the Khronos validator. */
export async function validateGlb(path) {
  const report = await validator.validateBytes(new Uint8Array(readFileSync(path)));
  return report;
}
