/**
 * The runtime character loader.
 *
 * GLB and VRM share one path: GLTFLoader reads the file and the three-vrm
 * plugin adds VRM data when the file carries the VRMC_vrm extension. The audit
 * checks what the studio relies on: a skin, the core VRM humanoid bones, known
 * joint names, normalized weights, materials and morph targets.
 *
 * No model file is bundled here. The caller passes a URL.
 */
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { VRMLoaderPlugin, VRMUtils, type VRM } from "@pixiv/three-vrm";

import { CORE_HUMANOID_BONES, VRM_HUMANOID_BONES } from "../characters/sheet.ts";
import { isAllowedResource } from "./resource-policy.ts";

export interface CharacterAudit {
  isVrm: boolean;
  skins: number;
  joints: string[];
  missingCoreBones: string[];
  unknownJoints: string[];
  unweightedVertices: number;
  materials: string[];
  morphTargets: string[];
  triangles: number;
  textureBytes: number;
  vrmMissingCoreBones: string[];
}

const KNOWN_BONES = new Set(VRM_HUMANOID_BONES);
export const TEXTURE_SLOTS = ["map", "normalMap", "roughnessMap", "metalnessMap", "emissiveMap", "aoMap"] as const;

export interface LoadedCharacter {
  scene: THREE.Group;
  vrm: VRM | null;
  audit: CharacterAudit;
}

export interface LoadOptions {
  restrictResources?: boolean;
}

export async function loadCharacter(url: string, options: LoadOptions = {}): Promise<LoadedCharacter> {
  const manager = new THREE.LoadingManager();
  const blocked: string[] = [];
  const failed: string[] = [];
  if (options.restrictResources) {
    // A local preview must be one self-contained file. Allow that file and
    // the data URIs inside it; block network paths, including same-origin
    // routes that another page asset could expose.
    const fileUrl = new URL(url, window.location.href).href;
    manager.onError = (resource) => {
      failed.push(resource);
    };
    manager.setURLModifier((resource) => {
      if (isAllowedResource(fileUrl, resource, window.location.href)) return resource;
      blocked.push(resource);
      throw new Error("This file references an outside resource.");
    });
  }
  const loader = new GLTFLoader(manager);
  loader.register((parser) => new VRMLoaderPlugin(parser));
  const gltf = await loader.loadAsync(url);
  if (blocked.length > 0) {
    // GLTFLoader turns a failed texture into a null map and still resolves.
    // Reject the file so a missing texture cannot pass as a clean load.
    VRMUtils.deepDispose(gltf.scene);
    throw new Error(`This file references an outside resource: ${blocked[0]}`);
  }
  if (failed.length > 0) {
    VRMUtils.deepDispose(gltf.scene);
    const first = failed[0];
    const label = first.startsWith("data:") ? "an embedded data resource" : first;
    throw new Error(`This file has a resource that could not be read: ${label}`);
  }
  const vrm = (gltf.userData.vrm as VRM | undefined) ?? null;
  // VRM 0.x faces the other way. Turn it to match VRM 1.0 and the stage camera.
  if (vrm) VRMUtils.rotateVRM0(vrm);
  return { scene: gltf.scene, vrm, audit: auditCharacter(gltf.scene, vrm) };
}

export function auditCharacter(scene: THREE.Object3D, vrm: VRM | null = null): CharacterAudit {
  const joints = new Set<string>();
  const materials = new Set<string>();
  const morphTargets = new Set<string>();
  const images = new Set<string>();
  const skeletons = new Set<THREE.Skeleton>();
  let triangles = 0;
  let textureBytes = 0;
  let unweightedVertices = 0;

  scene.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (mesh.isMesh) {
      // GLTFLoader turns strips and fans into triangles and builds Points or
      // Line objects for other modes, so an isMesh here is a triangle mesh.
      const geometry = mesh.geometry;
      const count = geometry.index ? geometry.index.count : (geometry.getAttribute("position")?.count ?? 0);
      triangles += Math.floor(count / 3);

      const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const material of list) {
        if (!material) continue;
        if (material.name) materials.add(material.name);
        for (const slot of TEXTURE_SLOTS) {
          const texture = (material as unknown as Record<string, THREE.Texture | null>)[slot];
          if (!texture) continue;
          const image = texture.image as { uuid?: string; width?: number; height?: number } | undefined;
          if (!image) continue;
          const key = image.uuid ?? texture.uuid;
          if (images.has(key)) continue;
          images.add(key);
          // RGBA8 estimate. Mipmaps and compressed formats are not counted yet.
          textureBytes += (image.width ?? 0) * (image.height ?? 0) * 4;
        }
      }
    }

    const skinned = object as THREE.SkinnedMesh;
    if (skinned.isSkinnedMesh) {
      // One skin can become one SkinnedMesh per material primitive. Count the
      // skeletons, not the primitives.
      skeletons.add(skinned.skeleton);
      for (const bone of skinned.skeleton.bones) {
        if (bone.name) joints.add(bone.name);
      }
      if (skinned.morphTargetDictionary) {
        for (const name of Object.keys(skinned.morphTargetDictionary)) morphTargets.add(name);
      }
      const weights = skinned.geometry.getAttribute("skinWeight");
      if (weights) {
        for (let vertex = 0; vertex < weights.count; vertex += 1) {
          const sum = weights.getX(vertex) + weights.getY(vertex) + weights.getZ(vertex) + weights.getW(vertex);
          // Same 0.01 tolerance as the mount gate, so quantized weights agree.
          if (Math.abs(sum - 1) > 0.01) unweightedVertices += 1;
        }
      }
    }
  });

  const jointList = [...joints].sort();
  const missingCoreBones = CORE_HUMANOID_BONES.filter((bone) => !joints.has(bone));
  const unknownJoints = jointList.filter((bone) => !KNOWN_BONES.has(bone));

  let vrmMissingCoreBones: string[] = [];
  if (vrm?.humanoid) {
    const humanBones = vrm.humanoid.humanBones as unknown as Record<string, { node?: THREE.Object3D | null }>;
    vrmMissingCoreBones = CORE_HUMANOID_BONES.filter((bone) => !humanBones?.[bone]?.node);
  }

  return {
    isVrm: vrm !== null,
    skins: skeletons.size,
    joints: jointList,
    missingCoreBones,
    unknownJoints,
    unweightedVertices,
    materials: [...materials].sort(),
    morphTargets: [...morphTargets].sort(),
    triangles,
    textureBytes,
    vrmMissingCoreBones,
  };
}
