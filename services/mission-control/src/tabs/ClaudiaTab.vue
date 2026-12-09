<script setup lang="ts">
import { appState } from "../store";
import ClaudiaAvatar from "../components/ClaudiaAvatar.vue";
import { CLAUDIA_MODEL_ID, CLAUDIA_RUNTIME_PROMPT } from "../claudia/claudia.ts";
import assetManifest from "../claudia/asset-manifest.json";

const avatarAsset = assetManifest.assets.find((entry) => entry.id === "claudia-avatar-geometry");
const promptAsset = assetManifest.assets.find((entry) => entry.id === "claudia-prompt-copy");
</script>

<template>
  <section>
    <h1 class="anim-enter">Claudia · the 3D operator</h1>
    <p class="hint anim-enter">
      An original, clearly non-human hologram, built only from three.js geometry written for this
      workbench. No downloaded mesh, texture, rig or voice. She is dressed for a stream: long coat,
      high collar, full trousers and gloves.
    </p>

    <div class="grid cols-2" style="margin-top: 16px; align-items: start">
      <div class="card anim-enter">
        <header>
          <h3>Her stage</h3>
          <span class="badge pass">body only · no model call</span>
        </header>
        <ClaudiaAvatar :motion="appState.motion" />
        <p class="hint" style="margin: 10px 0 0">
          <span class="mono">Reduced Motion</span> in the header stops the idle loop and the pointer
          look; the pose stays readable.
        </p>
      </div>

      <div class="grid" style="gap: 16px">
        <div class="card anim-enter">
          <header>
            <h3>Identity</h3>
            <span class="badge info">original design</span>
          </header>
          <dl class="kv">
            <dt>Name</dt><dd>Claudia</dd>
            <dt>Form</dt><dd>Non-human hologram: machine shell, visor, headset</dd>
            <dt>Dress</dt><dd>Long coat, high collar, full trousers, gloves</dd>
            <dt>Props</dt><dd>Operator tablet and badge, built from geometry</dd>
            <dt>Model</dt><dd class="mono">{{ CLAUDIA_MODEL_ID }}</dd>
          </dl>
        </div>

        <div class="card anim-enter">
          <header>
            <h3>Asset record</h3>
            <span class="badge pass">sha-256 gate</span>
          </header>
          <dl class="kv">
            <dt>Asset</dt><dd class="mono">{{ avatarAsset?.id }}</dd>
            <dt>Kind</dt><dd class="mono">{{ avatarAsset?.kind }}</dd>
            <dt>License</dt><dd>{{ avatarAsset?.license }}</dd>
            <dt>Source</dt><dd>{{ avatarAsset?.source }}</dd>
            <dt>SHA-256</dt>
            <dd class="mono" style="overflow-wrap: anywhere">{{ avatarAsset?.sha256 }}</dd>
            <dt>Prompt copy</dt>
            <dd class="mono" style="overflow-wrap: anywhere">{{ promptAsset?.sha256 }}</dd>
          </dl>
          <p class="hint" style="margin: 0">
            Gate: <span class="mono">node scripts/verify-claudia-assets.mjs</span> — verifies every hash,
            license and the SFW path boundary.
          </p>
        </div>

        <div class="card anim-enter">
          <header>
            <h3>System prompt</h3>
            <span class="badge info">vendored · drift-tested</span>
          </header>
          <p class="hint" style="margin: 0 0 8px">
            First line names the source of truth:
            <span class="mono">.agents/subagents/claudia/SOUL.md</span> in
            <span class="mono">Trollz1004/ANTIGRAVITY</span>. The model line is added at load time; this
            stage has no model attached, and says so.
          </p>
          <details class="drawer">
            <summary>▸ Read the loaded prompt</summary>
            <pre style="max-height: 300px">{{ CLAUDIA_RUNTIME_PROMPT }}</pre>
          </details>
        </div>
      </div>
    </div>
  </section>
</template>
