/**
 * character-sheet — the one gate for every studio character.
 *
 * A sheet is refused when its version is unknown, its audience is not
 * all-audience, its outfit leaves a body uncovered, its rig uses a bone name
 * that is not a VRM humanoid bone, an asset has an unknown license, a missing
 * hash or a hash that does not match the file, or a path leaves the repo.
 *
 * Nothing here loads a model. The gate answers one question: may this
 * character mount?
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, realpathSync, statSync } from "node:fs";
import { basename, dirname, isAbsolute, posix, relative, resolve, win32 } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
export const ROOT = resolve(HERE, "../..");
export const SHEET_DIR = resolve(ROOT, "services/mission-control/src/characters");
export const CLAUDIA_SHEET_PATH = resolve(SHEET_DIR, "claudia.character.json");
export const SCHEMA_VERSION = 1;

const boneFile = JSON.parse(readFileSync(resolve(SHEET_DIR, "vrm-humanoid-bones.json"), "utf8"));
export const CORE_HUMANOID_BONES = boneFile.core;
export const VRM_HUMANOID_BONES = [...boneFile.core, ...boneFile.optional];
const BONE_SET = new Set(VRM_HUMANOID_BONES);

export const ROLES = ["stream-operator", "stream-lane", "npc", "player-preset"];
export const OUTFIT_SLOTS = ["head", "top", "bottom", "feet", "hands", "accessory"];
export const REQUIRED_COVERAGE = ["top", "bottom", "feet"];
export const ANIMATION_IDS = [
  "idle",
  "walk",
  "turn",
  "talk",
  "typing",
  "point",
  "cheer",
  "shrug",
  "facepalm",
  "victory",
];
export const EXPRESSION_IDS = [
  "neutral",
  "happy",
  "angry",
  "sad",
  "relaxed",
  "surprised",
  "blink",
  "blinkLeft",
  "blinkRight",
  "lookAt",
  "aa",
  "ih",
  "ou",
  "ee",
  "oh",
];
export const ASSET_KINDS = [
  "threejs-geometry",
  "prompt-copy",
  "soul-snapshot",
  "glb",
  "vrm",
  "texture",
  "animation",
  "audio",
  "font",
  "image",
];

const SHA256_RE = /^[a-f0-9]{64}$/i;
const ID_RE = /^[a-z][a-z0-9-]{1,31}$/;
const COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const BLOCKED_SEGMENTS = ["adult", "nsfw", "dating", "youandinotai.com", "onlyfans"];

/**
 * Licenses the studio accepts. House originals use a "Private —" line because
 * they have no public license; everything else must be permissive or
 * attribution-only. Non-commercial, no-derivatives and unknown values fail.
 */
const LICENSE_PATTERNS = [
  /^CC0-1\.0$/i,
  /^MIT$/i,
  /^Apache-2\.0$/i,
  /^BSD-[23]-Clause$/i,
  /^CC-BY-[34]\.0$/i,
];

export const REASON = {
  INVALID_SHEET: "INVALID_SHEET",
  INVALID_JSON: "INVALID_JSON",
  EMPTY_SHEET_SET: "EMPTY_SHEET_SET",
  UNSUPPORTED_SCHEMA_VERSION: "UNSUPPORTED_SCHEMA_VERSION",
  MISSING_ID: "MISSING_ID",
  DUPLICATE_ID: "DUPLICATE_ID",
  MISSING_NAME: "MISSING_NAME",
  INVALID_ROLE: "INVALID_ROLE",
  AUDIENCE_NOT_ALL: "AUDIENCE_NOT_ALL",
  INVALID_BODY: "INVALID_BODY",
  RIG_NOT_VRM: "RIG_NOT_VRM",
  RIG_NOT_BOUND: "RIG_NOT_BOUND",
  UNKNOWN_BONE: "UNKNOWN_BONE",
  MISSING_CORE_BONE: "MISSING_CORE_BONE",
  INVALID_PROPORTIONS: "INVALID_PROPORTIONS",
  MISSING_OUTFIT: "MISSING_OUTFIT",
  MISSING_GARMENT: "MISSING_GARMENT",
  UNKNOWN_MATERIAL: "UNKNOWN_MATERIAL",
  UNKNOWN_OUTFIT_ASSET: "UNKNOWN_OUTFIT_ASSET",
  INVALID_MATERIAL: "INVALID_MATERIAL",
  UNKNOWN_ANIMATION: "UNKNOWN_ANIMATION",
  UNKNOWN_EXPRESSION: "UNKNOWN_EXPRESSION",
  VOICE_MISSING_LICENSE: "VOICE_MISSING_LICENSE",
  INVALID_PERSONA: "INVALID_PERSONA",
  MISSING_PERSONA: "MISSING_PERSONA",
  EMPTY_MANIFEST: "EMPTY_MANIFEST",
  MISSING_PATH: "MISSING_PATH",
  OUT_OF_ROOT: "OUT_OF_ROOT",
  SFW_BOUNDARY_VIOLATION: "SFW_BOUNDARY_VIOLATION",
  MISSING_SHA256: "MISSING_SHA256",
  SHA_MISMATCH: "SHA_MISMATCH",
  MISSING_FILE: "MISSING_FILE",
  MISSING_LICENSE: "MISSING_LICENSE",
  UNKNOWN_LICENSE: "UNKNOWN_LICENSE",
  MISSING_SOURCE: "MISSING_SOURCE",
  MISSING_KIND: "MISSING_KIND",
  UNKNOWN_ASSET_KIND: "UNKNOWN_ASSET_KIND",
  DUPLICATE_ASSET: "DUPLICATE_ASSET",
  INVALID_BUDGET: "INVALID_BUDGET",
  UNKNOWN_FIELD: "UNKNOWN_FIELD",
  DUPLICATE_BONE: "DUPLICATE_BONE",
  DUPLICATE_MATERIAL: "DUPLICATE_MATERIAL",
  INVALID_OUTFIT: "INVALID_OUTFIT",
  INVALID_ASSET: "INVALID_ASSET",
  VOICE_MISSING_HASH: "VOICE_MISSING_HASH",
};

const TOP_LEVEL_KEYS = new Set([
  "schemaVersion",
  "id",
  "name",
  "role",
  "audience",
  "body",
  "outfit",
  "materials",
  "animations",
  "expressions",
  "voice",
  "persona",
  "assets",
  "budget",
]);
const BODY_KEYS = new Set(["kind", "rig", "heightMeters", "proportions", "blendShapes"]);
const RIG_KEYS = new Set(["standard", "bound", "bones"]);
const PROPORTION_KEYS = ["head", "shoulders", "torso", "legs"];
const OUTFIT_KEYS = new Set(["item", "material", "asset"]);
const MATERIAL_KEYS = new Set(["id", "baseColor", "metalness", "roughness"]);
const ASSET_KEYS = new Set(["id", "kind", "path", "sha256", "license", "source"]);
const VOICE_KEYS = new Set(["id", "license", "source", "sha256"]);
const PERSONA_KEYS = new Set(["soulPath", "sourceRepo", "vendoredPath"]);

// A sheet is shared between Windows and Linux checkouts, so a persona path is refused when it is
// absolute on either platform (C:\\x, \\\\server\\x, /x) or names a drive (C:x).
function isAbsoluteOnAnyPlatform(p) {
  return posix.isAbsolute(p) || win32.isAbsolute(p) || /^[A-Za-z]:/.test(p);
}
const BUDGET_KEYS = new Set(["trianglesFull", "trianglesLods", "texturePx"]);

export function sha256File(path) {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

export function isKnownLicense(value) {
  if (typeof value !== "string") return false;
  const license = value.trim();
  if (!license) return false;
  if (license.startsWith("Private — ") || license.startsWith("Private - ")) return true;
  return LICENSE_PATTERNS.some((pattern) => pattern.test(license));
}

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function safeRepoTarget(root, path) {
  if (typeof path !== "string" || path.length === 0) return null;
  const target = resolve(root, path);
  const rel = relative(root, target);
  if (rel.startsWith("..") || isAbsolute(rel)) return null;
  return target;
}

function checkAsset(asset, root, add) {
  const id = asset?.id ?? "(unnamed)";
  if (!asset || !isPlainObject(asset)) {
    add(REASON.INVALID_SHEET, "an asset entry is not an object");
    return null;
  }
  if (typeof asset.id !== "string" || asset.id.length === 0) add(REASON.MISSING_ID, `asset ${id} has no id`);
  if (typeof asset.kind !== "string" || asset.kind.length === 0) {
    add(REASON.MISSING_KIND, `asset ${id} has no kind`);
  } else if (!ASSET_KINDS.includes(asset.kind)) {
    add(REASON.UNKNOWN_ASSET_KIND, `asset ${id} kind "${asset.kind}" is not in the studio list`);
  }
  if (typeof asset.license !== "string" || asset.license.trim().length === 0) {
    add(REASON.MISSING_LICENSE, `asset ${id} has no license`);
  } else if (!isKnownLicense(asset.license)) {
    add(REASON.UNKNOWN_LICENSE, `asset ${id} license "${asset.license}" is not permissive`);
  }
  if (typeof asset.source !== "string" || asset.source.trim().length === 0) {
    add(REASON.MISSING_SOURCE, `asset ${id} has no source`);
  }
  if (typeof asset.sha256 !== "string" || !SHA256_RE.test(asset.sha256)) {
    add(REASON.MISSING_SHA256, `asset ${id} has no 64-hex SHA-256`);
  }
  if (!asset.path || typeof asset.path !== "string") {
    add(REASON.MISSING_PATH, `asset ${id} has no path`);
    return null;
  }

  const lowered = asset.path.toLowerCase();
  const segment = BLOCKED_SEGMENTS.find((entry) => lowered.includes(entry));
  if (segment) add(REASON.SFW_BOUNDARY_VIOLATION, `asset ${id} path contains "${segment}"`);

  const target = safeRepoTarget(root, asset.path);
  if (!target) {
    add(REASON.OUT_OF_ROOT, `asset ${id} path escapes the repository`);
    return null;
  }
  if (!existsSync(target)) {
    add(REASON.MISSING_FILE, `asset ${id} expected file at ${asset.path}`);
    return null;
  }

  let stats;
  try {
    stats = statSync(target);
  } catch (error) {
    add(REASON.INVALID_ASSET, `asset ${id} cannot be read: ${error.message}`);
    return null;
  }
  if (!stats.isFile()) {
    add(REASON.INVALID_ASSET, `asset ${id} is not a regular file`);
    return null;
  }

  // A symlink inside the repo can still point outside it. Resolve both sides
  // before hashing, so the path boundary is real and not only lexical.
  try {
    const realTarget = realpathSync(target);
    const realRoot = realpathSync(root);
    const realRel = relative(realRoot, realTarget);
    if (realRel.startsWith("..") || isAbsolute(realRel)) {
      add(REASON.OUT_OF_ROOT, `asset ${id} resolves outside the repository`);
      return null;
    }
  } catch (error) {
    add(REASON.INVALID_ASSET, `asset ${id} cannot be resolved: ${error.message}`);
    return null;
  }

  if (typeof asset.sha256 === "string" && SHA256_RE.test(asset.sha256)) {
    let actual;
    try {
      actual = sha256File(target);
    } catch (error) {
      add(REASON.INVALID_ASSET, `asset ${id} cannot be hashed: ${error.message}`);
      return null;
    }
    if (actual !== asset.sha256.toLowerCase()) {
      add(REASON.SHA_MISMATCH, `asset ${id} expected ${asset.sha256}, got ${actual}`);
    }
  }
  return asset.id;
}

/**
 * Validate one sheet. Returns every problem, not the first, so a fixer sees
 * the whole list. `mounted` holds the asset ids only when no problem was found.
 */
export function validateCharacterSheet(sheet, { root = ROOT } = {}) {
  const problems = [];
  const add = (code, detail) => problems.push({ code, detail });

  if (!isPlainObject(sheet)) {
    add(REASON.INVALID_SHEET, "sheet is not an object");
    return { ok: false, id: null, problems, mounted: [] };
  }

  for (const key of Object.keys(sheet)) {
    if (!TOP_LEVEL_KEYS.has(key)) add(REASON.UNKNOWN_FIELD, `unknown top-level field "${key}"`);
  }

  if (sheet.schemaVersion !== SCHEMA_VERSION) {
    add(
      REASON.UNSUPPORTED_SCHEMA_VERSION,
      `schemaVersion ${JSON.stringify(sheet.schemaVersion)} is not ${SCHEMA_VERSION}`,
    );
  }
  if (typeof sheet.id !== "string" || !ID_RE.test(sheet.id)) {
    add(REASON.MISSING_ID, "id must be a lowercase slug of 2-32 characters");
  }
  if (typeof sheet.name !== "string" || sheet.name.trim().length === 0) {
    add(REASON.MISSING_NAME, "name is missing");
  }
  if (!ROLES.includes(sheet.role)) {
    add(REASON.INVALID_ROLE, `role ${JSON.stringify(sheet.role)} is not one of ${ROLES.join(", ")}`);
  }
  if (sheet.audience !== "all-audience") {
    add(REASON.AUDIENCE_NOT_ALL, `audience must be "all-audience", got ${JSON.stringify(sheet.audience)}`);
  }

  // Body and rig.
  const body = sheet.body;
  if (!isPlainObject(body)) {
    add(REASON.INVALID_BODY, "body is missing");
  } else {
    for (const key of Object.keys(body)) {
      if (!BODY_KEYS.has(key)) add(REASON.UNKNOWN_FIELD, `unknown body field "${key}"`);
    }
    if (!["procedural", "vrm", "glb"].includes(body.kind)) {
      add(REASON.INVALID_BODY, `body.kind ${JSON.stringify(body.kind)} is not procedural, vrm or glb`);
    }
    if (!isPlainObject(body.rig)) {
      add(REASON.INVALID_BODY, "body.rig is missing");
    } else {
      for (const key of Object.keys(body.rig)) {
        if (!RIG_KEYS.has(key)) add(REASON.UNKNOWN_FIELD, `unknown rig field "${key}"`);
      }
      if (body.rig.standard !== "vrm-humanoid") {
        add(REASON.RIG_NOT_VRM, `rig.standard must be "vrm-humanoid", got ${JSON.stringify(body.rig.standard)}`);
      }
      if (typeof body.rig.bound !== "boolean") {
        add(REASON.RIG_NOT_BOUND, "rig.bound must say whether the mesh is skinned");
      } else if (body.kind !== "procedural" && body.rig.bound !== true) {
        add(REASON.RIG_NOT_BOUND, `a ${body.kind} character must be bound to its bones`);
      }
      const bones = Array.isArray(body.rig.bones) ? body.rig.bones : [];
      if (bones.length === 0) add(REASON.INVALID_BODY, "rig.bones is empty");
      if (new Set(bones).size !== bones.length) add(REASON.DUPLICATE_BONE, "rig.bones lists a bone twice");
      for (const bone of bones) {
        if (typeof bone !== "string" || !BONE_SET.has(bone)) {
          add(REASON.UNKNOWN_BONE, `"${bone}" is not a VRM humanoid bone`);
        }
      }
      for (const bone of CORE_HUMANOID_BONES) {
        if (!bones.includes(bone)) add(REASON.MISSING_CORE_BONE, `core bone "${bone}" is missing`);
      }
    }
    if (typeof body.heightMeters !== "number" || body.heightMeters < 1.2 || body.heightMeters > 2.3) {
      add(REASON.INVALID_BODY, "heightMeters must be between 1.2 and 2.3");
    }
    if (!isPlainObject(body.proportions)) {
      add(REASON.INVALID_PROPORTIONS, "proportions are missing");
    } else {
      for (const key of PROPORTION_KEYS) {
        if (!(key in body.proportions)) add(REASON.INVALID_PROPORTIONS, `proportion "${key}" is missing`);
      }
      for (const [key, value] of Object.entries(body.proportions)) {
        if (!PROPORTION_KEYS.includes(key)) {
          add(REASON.INVALID_PROPORTIONS, `unknown proportion "${key}"`);
        } else if (typeof value !== "number" || value < 0.5 || value > 1.5) {
          add(REASON.INVALID_PROPORTIONS, `proportion "${key}" must be between 0.5 and 1.5`);
        }
      }
    }
    if (!Array.isArray(body.blendShapes) || body.blendShapes.length === 0) {
      add(REASON.INVALID_BODY, "blendShapes is empty");
    } else if (body.blendShapes.some((shape) => typeof shape !== "string" || shape.length === 0)) {
      add(REASON.INVALID_BODY, "blendShapes must be non-empty strings");
    }
  }

  // Outfit and materials.
  const materials = Array.isArray(sheet.materials) ? sheet.materials : [];
  const materialIds = new Set();
  if (materials.length === 0) add(REASON.INVALID_MATERIAL, "materials is empty");
  for (const material of materials) {
    if (!isPlainObject(material) || typeof material.id !== "string" || !/^[a-z][A-Za-z0-9-]*$/.test(material.id)) {
      add(REASON.INVALID_MATERIAL, "a material entry has no valid id");
      continue;
    }
    for (const key of Object.keys(material)) {
      if (!MATERIAL_KEYS.has(key)) add(REASON.UNKNOWN_FIELD, `unknown material field "${key}"`);
    }
    if (materialIds.has(material.id)) add(REASON.DUPLICATE_MATERIAL, `material id "${material.id}" appears twice`);
    materialIds.add(material.id);
    if (typeof material.baseColor !== "string" || !COLOR_RE.test(material.baseColor)) {
      add(REASON.INVALID_MATERIAL, `material ${material.id} has no six-digit hex baseColor`);
    }
    for (const key of ["metalness", "roughness"]) {
      if (typeof material[key] !== "number" || material[key] < 0 || material[key] > 1) {
        add(REASON.INVALID_MATERIAL, `material ${material.id} ${key} must be between 0 and 1`);
      }
    }
  }

  const assets = Array.isArray(sheet.assets) ? sheet.assets : [];
  const assetIds = new Set();
  if (assets.length === 0) add(REASON.EMPTY_MANIFEST, "sheet lists no assets");
  for (const asset of assets) {
    if (asset && typeof asset === "object" && !Array.isArray(asset)) {
      for (const key of Object.keys(asset)) {
        if (!ASSET_KEYS.has(key)) add(REASON.UNKNOWN_FIELD, `unknown asset field "${key}"`);
      }
    }
    if (asset?.id) {
      if (typeof asset.id !== "string") add(REASON.INVALID_ASSET, "asset id must be a string");
      if (assetIds.has(asset.id)) add(REASON.DUPLICATE_ASSET, `asset id "${asset.id}" appears twice`);
      assetIds.add(asset.id);
    }
  }

  const outfit = sheet.outfit;
  if (!isPlainObject(outfit)) {
    add(REASON.MISSING_OUTFIT, "outfit is missing");
  } else {
    for (const slot of OUTFIT_SLOTS) {
      if (!isPlainObject(outfit[slot])) {
        add(REASON.MISSING_OUTFIT, `outfit slot "${slot}" is missing`);
      }
    }
    for (const slot of REQUIRED_COVERAGE) {
      if (!isPlainObject(outfit[slot]) || typeof outfit[slot].item !== "string" || outfit[slot].item.trim() === "") {
        add(REASON.MISSING_GARMENT, `outfit slot "${slot}" must always carry a garment`);
      }
    }
    for (const slot of OUTFIT_SLOTS) {
      const entry = outfit[slot];
      if (!isPlainObject(entry)) continue;
      for (const key of Object.keys(entry)) {
        if (!OUTFIT_KEYS.has(key)) add(REASON.UNKNOWN_FIELD, `unknown outfit field "${key}" in "${slot}"`);
      }
      if (typeof entry.item !== "string" || entry.item.trim() === "") {
        add(REASON.INVALID_OUTFIT, `outfit slot "${slot}" needs a non-empty item name`);
      }
      if (entry.material !== null && entry.material !== undefined) {
        if (typeof entry.material !== "string" || !materialIds.has(entry.material)) {
          add(REASON.UNKNOWN_MATERIAL, `outfit slot "${slot}" names unknown material "${entry.material}"`);
        }
      }
      if (entry.asset !== null && entry.asset !== undefined) {
        if (typeof entry.asset !== "string" || !assetIds.has(entry.asset)) {
          add(REASON.UNKNOWN_OUTFIT_ASSET, `outfit slot "${slot}" names unknown asset "${entry.asset}"`);
        }
      }
    }
  }

  const animations = Array.isArray(sheet.animations) ? sheet.animations : [];
  if (animations.length === 0) add(REASON.UNKNOWN_ANIMATION, "animations is empty");
  for (const animation of animations) {
    if (!ANIMATION_IDS.includes(animation)) add(REASON.UNKNOWN_ANIMATION, `unknown animation "${animation}"`);
  }
  const expressions = Array.isArray(sheet.expressions) ? sheet.expressions : [];
  if (expressions.length === 0) add(REASON.UNKNOWN_EXPRESSION, "expressions is empty");
  for (const expression of expressions) {
    if (!EXPRESSION_IDS.includes(expression)) add(REASON.UNKNOWN_EXPRESSION, `unknown expression "${expression}"`);
  }

  // Voice is null until a licensed voice exists.
  if (sheet.voice !== null) {
    if (!isPlainObject(sheet.voice)) {
      add(REASON.VOICE_MISSING_LICENSE, "voice must be null or an object with a license");
    } else {
      for (const key of Object.keys(sheet.voice)) {
        if (!VOICE_KEYS.has(key)) add(REASON.UNKNOWN_FIELD, `unknown voice field "${key}"`);
      }
      if (typeof sheet.voice.id !== "string" || !sheet.voice.id) {
        add(REASON.VOICE_MISSING_LICENSE, "voice has no id");
      }
      if (typeof sheet.voice.license !== "string" || !isKnownLicense(sheet.voice.license)) {
        add(REASON.VOICE_MISSING_LICENSE, "voice has no known license");
      }
      if (typeof sheet.voice.source !== "string" || !sheet.voice.source) {
        add(REASON.VOICE_MISSING_LICENSE, "voice has no source");
      }
      if (typeof sheet.voice.sha256 !== "string" || !SHA256_RE.test(sheet.voice.sha256)) {
        add(REASON.VOICE_MISSING_HASH, "voice has no 64-hex SHA-256");
      }
    }
  }

  // Persona: a house soul path, or blank.
  if (!isPlainObject(sheet.persona)) {
    add(REASON.MISSING_PERSONA, "persona is missing; use { \"soulPath\": \"\" } when blank");
  } else {
    for (const key of Object.keys(sheet.persona)) {
      if (!PERSONA_KEYS.has(key)) add(REASON.UNKNOWN_FIELD, `unknown persona field "${key}"`);
    }
    if (typeof sheet.persona.soulPath !== "string") {
      add(REASON.INVALID_PERSONA, "persona.soulPath must be a string, or empty");
    } else if (sheet.persona.soulPath.trim() !== "") {
      const soulPath = sheet.persona.soulPath;
      if (isAbsoluteOnAnyPlatform(soulPath) || soulPath.includes("..") || !soulPath.endsWith(".md")) {
        add(REASON.INVALID_PERSONA, "persona.soulPath must be a repo-relative .md path");
      }
      const vendored = sheet.persona.vendoredPath;
      if (typeof vendored === "string" && vendored.trim() !== "") {
        const target = safeRepoTarget(root, vendored);
        if (!target || !existsSync(target)) {
          add(REASON.INVALID_PERSONA, `persona.vendoredPath does not exist: ${vendored}`);
        }
      }
    }
    for (const key of ["sourceRepo", "vendoredPath"]) {
      if (sheet.persona[key] !== undefined && typeof sheet.persona[key] !== "string") {
        add(REASON.INVALID_PERSONA, `persona.${key} must be a string when present`);
      }
    }
  }

  // Budget.
  const budget = sheet.budget;
  if (!isPlainObject(budget)) {
    add(REASON.INVALID_BUDGET, "budget is missing");
  } else {
    for (const key of Object.keys(budget)) {
      if (!BUDGET_KEYS.has(key)) add(REASON.UNKNOWN_FIELD, `unknown budget field "${key}"`);
    }
    if (!Number.isInteger(budget.trianglesFull) || budget.trianglesFull <= 0) {
      add(REASON.INVALID_BUDGET, "budget.trianglesFull must be a positive integer");
    }
    if (!Number.isInteger(budget.texturePx) || budget.texturePx < 256 || budget.texturePx > 4096) {
      add(REASON.INVALID_BUDGET, "budget.texturePx must be between 256 and 4096");
    }
    if (
      budget.trianglesLods !== undefined &&
      (!Array.isArray(budget.trianglesLods) ||
        budget.trianglesLods.some((value) => !Number.isInteger(value) || value <= 0))
    ) {
      add(REASON.INVALID_BUDGET, "budget.trianglesLods must be positive integers");
    }
    if (sheet.role === "npc" && (!Array.isArray(budget.trianglesLods) || budget.trianglesLods.length !== 3)) {
      add(REASON.INVALID_BUDGET, "an NPC budget needs three level-of-detail counts");
    }
  }

  const mounted = [];
  for (const asset of assets) {
    const id = checkAsset(asset, root, add);
    if (id) mounted.push(id);
  }

  return {
    ok: problems.length === 0,
    id: typeof sheet.id === "string" ? sheet.id : null,
    problems,
    mounted: problems.length === 0 ? mounted : [],
  };
}

export function listCharacterSheets() {
  if (!existsSync(SHEET_DIR)) return [];
  return readdirSync(SHEET_DIR)
    .filter((name) => name.endsWith(".character.json"))
    .sort()
    .map((name) => resolve(SHEET_DIR, name));
}

/**
 * Validate a set of sheets. An empty set is refused, not a green result.
 */
export function verifyCharacterSheets({ sheetFiles, root = ROOT, now = new Date() } = {}) {
  const files = sheetFiles ?? listCharacterSheets();
  const mounted = [];
  const blocked = [];
  const seen = new Map();

  if (files.length === 0) {
    blocked.push({
      id: "(sheets)",
      source: null,
      reasons: [{ code: REASON.EMPTY_SHEET_SET, detail: "no .character.json sheets were found" }],
    });
  }

  for (const file of files) {
    let sheet;
    try {
      sheet = JSON.parse(readFileSync(file, "utf8"));
    } catch (error) {
      blocked.push({
        id: basename(file),
        source: file,
        reasons: [{ code: REASON.INVALID_JSON, detail: error.message }],
      });
      continue;
    }

    const result = validateCharacterSheet(sheet, { root });
    const id = result.id ?? basename(file);
    if (result.id) {
      if (seen.has(result.id)) {
        result.problems.push({
          code: REASON.DUPLICATE_ID,
          detail: `id "${result.id}" is already used by ${seen.get(result.id)}`,
        });
      } else {
        seen.set(result.id, file);
      }
    }

    if (result.problems.length > 0) {
      blocked.push({ id, source: file, reasons: result.problems });
    } else {
      mounted.push({
        id: result.id,
        name: sheet.name,
        role: sheet.role,
        source: file,
        assets: result.mounted,
      });
    }
  }

  return {
    ok: blocked.length === 0 && mounted.length > 0,
    root,
    mounted,
    blocked,
    checkedAt: now.toISOString(),
  };
}

/** Backwards-compatible single-sheet entry point for the Claudia gate. */
export function verifyClaudiaAssets({ sheet, root = ROOT, now = new Date() } = {}) {
  const loaded = sheet ?? JSON.parse(readFileSync(CLAUDIA_SHEET_PATH, "utf8"));
  const result = validateCharacterSheet(loaded, { root });
  const mounted = (loaded.assets ?? [])
    .filter((asset) => result.mounted.includes(asset.id))
    .map((asset) => ({ id: asset.id, kind: asset.kind, path: asset.path, sha256: asset.sha256 }));
  return {
    ok: result.ok,
    root,
    mounted,
    blocked: result.ok
      ? []
      : [{ id: loaded.id ?? "claudia", path: null, reasons: result.problems }],
    checkedAt: now.toISOString(),
  };
}
