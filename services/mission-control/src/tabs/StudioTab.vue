<script setup lang="ts">
import { onBeforeUnmount, ref } from "vue";
import { appState } from "../store";
import StudioStage from "../studio/StudioStage.vue";
import type { CharacterAudit } from "../studio/load-character.ts";
import manifestJson from "../../../../assets/studio/mannequin/manifest.json";

interface StudioAsset {
  id: string;
  lod: number;
  triangles: number;
  budget: number;
  bytes: number;
  license: string;
  sha256: string;
}

interface StudioManifest {
  rig: { standard: string; bones: string[]; expressions: string[] };
  outfit: Record<string, string>;
  materials: string[];
  assets: StudioAsset[];
}

const manifest = manifestJson as unknown as StudioManifest;
const audit = ref<CharacterAudit | null>(null);
const fps = ref<number | null>(null);
const fileInput = ref<HTMLInputElement | null>(null);
const local = ref<{ url: string; label: string } | null>(null);
const localName = ref("");
const localError = ref("");
const MAX_LOCAL_BYTES = 5 * 1024 * 1024;

function openPicker() {
  fileInput.value?.click();
}

function pick(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  localError.value = "";
  const name = file.name.toLowerCase();
  if (!name.endsWith(".glb") && !name.endsWith(".vrm")) {
    localError.value = "Choose a .glb or .vrm file.";
    input.value = "";
    return;
  }
  if (file.size > MAX_LOCAL_BYTES) {
    localError.value = `The file is ${(file.size / 1024 / 1024).toFixed(1)} MB. The limit is 5 MB.`;
    input.value = "";
    return;
  }
  if (local.value) URL.revokeObjectURL(local.value.url);
  local.value = { url: URL.createObjectURL(file), label: file.name };
  localName.value = file.name;
  input.value = "";
}

function clearLocal() {
  if (local.value) URL.revokeObjectURL(local.value.url);
  local.value = null;
  localName.value = "";
  localError.value = "";
}

onBeforeUnmount(clearLocal);

function formatBytes(value: number): string {
  return value >= 1024 ? `${(value / 1024).toFixed(1)} KB` : `${value} B`;
}
</script>

<template>
  <section>
    <h1 class="anim-enter">Studio · import</h1>
    <p class="hint anim-enter">
      The workbench loads the exported rig fixture at runtime with three.js
      <span class="mono">GLTFLoader</span>, and registers       <span class="mono">@pixiv/three-vrm</span>
      so a VRM file takes the same path. Load a local <span class="mono">.glb</span> or
      <span class="mono">.vrm</span>: it stays in this browser tab and nothing is uploaded.
      Switch the level of detail to load a different GLB. The numbers below come from the file that
      just loaded, not from the manifest.
    </p>

    <div class="grid cols-2" style="margin-top: 16px; align-items: start">
      <div class="card anim-enter">
        <header>
          <h3>Runtime stage</h3>
          <div style="display: flex; gap: 8px; align-items: center">
            <button class="btn" @click="openPicker">Load GLB / VRM</button>
            <span class="badge pass">GLB · runtime load</span>
          </div>
        </header>
        <input ref="fileInput" type="file" accept=".glb,.vrm,model/gltf-binary" hidden @change="pick" />
        <StudioStage :source="local" :motion="appState.motion" @audit="audit = $event" @fps="fps = $event" />
        <p class="hint" v-if="local" style="margin: 10px 0 0">
          {{ localName }} · <button class="btn" @click="clearLocal">Clear</button>
        </p>
        <p class="hint" v-if="localError" style="margin: 10px 0 0; color: #ffb4a8">{{ localError }}</p>
        <p class="hint" style="margin: 10px 0 0">
          With <span class="mono">Reduced Motion on</span> the turntable stops and the stage draws one
          frame. No particles, camera moves or spring bones exist yet.
        </p>
      </div>

      <div class="grid" style="gap: 16px">
        <div class="card anim-enter">
          <header>
            <h3>What the file reports</h3>
            <span class="badge info">read after load</span>
          </header>
          <dl class="kv" v-if="audit">
            <dt>Type</dt><dd>{{ audit.isVrm ? "VRM" : "GLB" }}</dd>
            <dt>Skins</dt><dd>{{ audit.skins }}</dd>
            <dt>Joints</dt><dd>{{ audit.joints.length }}</dd>
            <dt>Unknown joints</dt><dd>{{ audit.unknownJoints.join(", ") || "none" }}</dd>
            <dt>Triangles</dt><dd>{{ audit.triangles.toLocaleString() }}</dd>
            <dt>Materials</dt><dd>{{ audit.materials.length }}</dd>
            <dt>Morph targets</dt><dd>{{ audit.morphTargets.join(", ") || "none" }}</dd>
            <dt>Texture memory</dt><dd>{{ formatBytes(audit.textureBytes) }}</dd>
            <dt>Frame rate</dt>
            <dd>{{ fps === null ? "static frame (reduced motion or loading)" : `${fps} fps` }}</dd>
          </dl>
          <p class="hint" v-else>No file has loaded yet.</p>
          <p class="hint" v-if="audit && audit.missingCoreBones.length">
            Missing core bones: <span class="mono">{{ audit.missingCoreBones.join(", ") }}</span>
          </p>
          <p class="hint" v-if="audit && audit.isVrm && audit.vrmMissingCoreBones.length">
            VRM humanoid is missing: <span class="mono">{{ audit.vrmMissingCoreBones.join(", ") }}</span>
          </p>
          <p class="hint" v-if="audit && audit.unweightedVertices > 0">
            Vertices with bad weights: <span class="mono">{{ audit.unweightedVertices }}</span>
          </p>
        </div>

        <div class="card anim-enter">
          <header>
            <h3>The fixture</h3>
            <span class="badge pass">sha-256 gate</span>
          </header>
          <dl class="kv">
            <dt>Rig</dt><dd class="mono">{{ manifest.rig.standard }} · {{ manifest.rig.bones.length }} bones</dd>
            <dt>Expressions</dt><dd class="mono">{{ manifest.rig.expressions.join(", ") }}</dd>
            <dt>Outfit</dt>
            <dd>{{ manifest.outfit.top }}, {{ manifest.outfit.bottom }}, {{ manifest.outfit.feet }}</dd>
            <dt>Materials</dt><dd class="mono">{{ manifest.materials.join(", ") }}</dd>
          </dl>
          <div class="table-wrap">
            <table>
              <thead>
                <tr><th>LOD</th><th>Triangles</th><th>Budget</th><th>Bytes</th></tr>
              </thead>
              <tbody>
                <tr v-for="asset in manifest.assets" :key="asset.id">
                  <td class="mono">{{ asset.lod }}</td>
                  <td>{{ asset.triangles.toLocaleString() }}</td>
                  <td>{{ asset.budget.toLocaleString() }}</td>
                  <td>{{ formatBytes(asset.bytes) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p class="hint" style="margin: 8px 0 0">
            Gate: <span class="mono">node scripts/verify-studio-glb.mjs</span>. Hash, budget, outfit,
            bones, weights, expressions and the Khronos validator all pass before these files mount.
          </p>
        </div>

        <div class="card anim-enter">
          <header>
            <h3>Not yet</h3>
            <span class="badge info">draft scope</span>
          </header>
          <ul class="checklist">
            <li>No real VRM has loaded. VRM 0.x and 1.0 use the same input; only the GLB fixture is tested so far.</li>
            <li>Claudia is still procedural geometry with <span class="mono">rig.bound: false</span>.</li>
            <li>No textures, so no baking or texture compression.</li>
            <li>No animation set and no spring bones; those are Job 6.</li>
          </ul>
        </div>
      </div>
    </div>
  </section>
</template>
