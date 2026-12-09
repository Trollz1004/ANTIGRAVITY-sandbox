#!/usr/bin/env python3
"""Check an exported GLB's rig, weights, morphs and materials in Blender.

This reads the file back, the same way a consumer would. It is not the mount
gate: the gate checks hashes and the Khronos validator. This script checks the
things a rigger needs: one armature, every core VRM humanoid bone, only known
bone names, skinned vertices with real weights, the expected morph targets and
at least one material.

Run from the repository root:

    blender -b -P tools/blender/check_rig.py -- \
        --glb assets/studio/mannequin/mannequin-lod0.glb --require-morphs

Exit 0 when every check passes, 1 when one fails.
"""
import argparse
import json
import os
import sys

import bpy

EXPRESSIONS = ["blink", "happy", "aa"]


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def load_bones():
    root = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
    path = os.path.join(root, "services", "mission-control", "src", "characters", "vrm-humanoid-bones.json")
    with open(path, "r", encoding="utf-8") as handle:
        data = json.load(handle)
    return data["core"], data["core"] + data["optional"]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--glb", required=True)
    parser.add_argument("--require-morphs", action="store_true")
    parser.add_argument("--json", action="store_true")
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    args = parser.parse_args(argv)

    core, known = load_bones()
    known_set = set(known)
    reset_scene()
    bpy.ops.import_scene.gltf(filepath=os.path.abspath(args.glb))

    armatures = [obj for obj in bpy.data.objects if obj.type == "ARMATURE"]
    meshes = [obj for obj in bpy.data.objects if obj.type == "MESH"]
    problems = []

    if len(armatures) != 1:
        problems.append(f"expected 1 armature, found {len(armatures)}")
    if not meshes:
        problems.append("no mesh in the file")

    bones = []
    missing_core = []
    unknown = []
    if armatures:
        bones = [bone.name for bone in armatures[0].data.bones]
        missing_core = [bone for bone in core if bone not in bones]
        unknown = [bone for bone in bones if bone not in known_set]
        if missing_core:
            problems.append(f"missing core bones: {', '.join(missing_core)}")
        if unknown:
            problems.append(f"unknown bone names: {', '.join(unknown)}")

    # The glTF importer adds a hidden Icosphere as a bone display shape. It is
    # not in the file. Only meshes bound to the armature are character meshes.
    character_meshes = [
        mesh for mesh in meshes if any(modifier.type == "ARMATURE" for modifier in mesh.modifiers)
    ]
    helpers = [mesh.name for mesh in meshes if mesh not in character_meshes]
    unweighted = 0
    morphs = []
    materials = set()
    for mesh in character_meshes:
        for vertex in mesh.data.vertices:
            if not any(group.weight > 0.0 for group in vertex.groups):
                unweighted += 1
        if mesh.data.shape_keys:
            morphs.extend(key.name for key in mesh.data.shape_keys.key_blocks if key.name != "Basis")
        for material in mesh.data.materials:
            if material and material.name:
                materials.add(material.name)

    if not character_meshes:
        problems.append("no mesh has an armature modifier")
    if unweighted:
        problems.append(f"{unweighted} vertices have no positive weight")
    if not materials:
        problems.append("no materials")
    if args.require_morphs:
        missing = [name for name in EXPRESSIONS if name not in morphs]
        if missing:
            problems.append(f"missing morph targets: {', '.join(missing)}")

    result = {
        "ok": not problems,
        "glb": os.path.relpath(os.path.abspath(args.glb), os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))).replace(os.sep, "/"),
        "armatures": len(armatures),
        "bones": len(bones),
        "missingCore": missing_core,
        "unknown": unknown,
        "meshes": len(meshes),
        "characterMeshes": len(character_meshes),
        "helperMeshes": helpers,
        "unweightedVertices": unweighted,
        "morphs": sorted(set(morphs)),
        "materials": sorted(materials),
        "problems": problems,
    }

    if args.json:
        print("RIG_CHECK " + json.dumps(result))
    else:
        print(f"Rig check — {result['glb']}")
        print(f"  armatures: {result['armatures']}   bones: {result['bones']}   meshes: {result['meshes']}")
        print(f"  character meshes: {result['characterMeshes']}   unweighted vertices: {unweighted}")
        print(f"  morphs: {', '.join(result['morphs']) or '(none)'}   materials: {len(materials)}")
        for problem in problems:
            print(f"  FAILED: {problem}")
        print("  RESULT: rig check passed" if result["ok"] else "  RESULT: rig check failed")

    raise SystemExit(0 if result["ok"] else 1)


if __name__ == "__main__":
    main()
