#!/usr/bin/env python3
"""Extract the remaining production runtime script boundaries from a shipped REBORN HTML entry.

The operation is intentionally behavior-preserving: each inline script body is copied byte-for-byte
into an ordered external JavaScript file and replaced with a synchronous script tag at the same
location. It does not refactor or rewrite simulation, renderer, input, audio, vehicle or app logic.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
from pathlib import Path

SCRIPT_RE = re.compile(r"<script(?P<attrs>[^>]*)>(?P<body>[\s\S]*?)</script>", re.IGNORECASE)

BOUNDARIES = [
    {
        "id": "core-simulation",
        "file": "core-simulation.js",
        "logicalBoundary": "Core",
        "marker": "/* 99½ REBORN — simulation.",
        "expectedGlobal": "RebornCore",
    },
    {
        "id": "story-runtime",
        "file": "story-runtime.js",
        "logicalBoundary": "Story",
        "marker": "/* 99½ REBORN / Build 003",
        "expectedGlobal": "RebornStory",
    },
    {
        "id": "world-scene",
        "file": "world-scene.js",
        "logicalBoundary": "Renderer",
        "marker": "/* Instanced WebGL2 scene + a dependency-free Canvas 3D compatibility renderer.",
        "expectedGlobal": "RebornWorldScene",
    },
    {
        "id": "vehicle-runtime",
        "file": "vehicle-runtime.js",
        "logicalBoundary": "Vehicle",
        "marker": "/* 99½ REBORN — Build 004 hero vehicle",
        "expectedGlobal": "RebornVehicle",
    },
    {
        "id": "scene-dressing",
        "file": "scene-dressing.js",
        "logicalBoundary": "Renderer",
        "marker": "/* Build 003: procedural, runtime 3D set dressing",
        "expectedGlobal": "RebornSceneDressing",
    },
    {
        "id": "reflection-capture",
        "file": "reflection-capture.js",
        "logicalBoundary": "Renderer",
        "marker": "/* Build 004 — bounded, double-buffered local reflection capture scheduling.",
        "expectedGlobal": "RebornReflectionCapture",
    },
    {
        "id": "renderer-runtime",
        "file": "renderer-runtime.js",
        "logicalBoundary": "Renderer",
        "marker": "/* Build 009: dependency-free WebGL2 material pipeline.",
        "expectedGlobal": "RebornRenderer",
    },
    {
        "id": "input-runtime",
        "file": "input-runtime.js",
        "logicalBoundary": "Input",
        "marker": "class Input {",
        "expectedGlobal": "RebornInput",
    },
    {
        "id": "audio-runtime",
        "file": "audio-runtime.js",
        "logicalBoundary": "Audio",
        "marker": "class AudioEngine {",
        "expectedGlobal": "RebornAudio",
    },
    {
        "id": "game-runtime",
        "file": "game-runtime.js",
        "logicalBoundary": "Application",
        "marker": "const C=RebornCore,S=RebornStory,$=id=>document.getElementById(id);",
        "expectedGlobal": "REBORN_RUNTIME",
    },
]


def sha(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def extract(index: Path, output_dir: Path, cache_tag: str, dry_run: bool = False) -> dict:
    raw = index.read_bytes()
    text = raw.decode("utf-8")
    matches = list(SCRIPT_RE.finditer(text))
    selected: list[tuple[dict, re.Match[str]]] = []

    for boundary in BOUNDARIES:
        found = [match for match in matches if "src=" not in match.group("attrs").lower() and boundary["marker"] in match.group("body")]
        if len(found) != 1:
            raise RuntimeError(f"Expected exactly one inline script for {boundary['id']}; found {len(found)}")
        selected.append((boundary, found[0]))

    offsets = [match.start() for _, match in selected]
    if offsets != sorted(offsets):
        raise RuntimeError("Boundary mapping is not in production execution order")
    if len(set(offsets)) != len(offsets):
        raise RuntimeError("Two boundaries resolved to the same script block")

    manifest_rows = []
    replacements = []
    for order, (boundary, match) in enumerate(selected, start=1):
        body = match.group("body")
        body_bytes = body.encode("utf-8")
        destination = output_dir / boundary["file"]
        tag = f'<script src="./{boundary["file"]}?v={cache_tag}"></script>'
        replacements.append((match.start(), match.end(), tag))
        manifest_rows.append({
            **boundary,
            "order": order,
            "inlineBytes": len(body_bytes),
            "inlineSha256": sha(body_bytes),
            "scriptTag": tag,
        })
        if not dry_run:
            destination.write_bytes(body_bytes)

    rewritten = text
    for start, end, tag in reversed(replacements):
        rewritten = rewritten[:start] + tag + rewritten[end:]

    remaining = []
    for match in SCRIPT_RE.finditer(rewritten):
        attrs = match.group("attrs") or ""
        body = match.group("body") or ""
        if "src=" not in attrs.lower() and body.strip():
            remaining.append({"offset": match.start(), "preview": body.strip()[:80]})
    if remaining:
        raise RuntimeError(f"Non-empty inline scripts remain after extraction: {remaining}")

    result = {
        "schema": "reborn-runtime-extraction-result-v1",
        "input": str(index),
        "inputBytes": len(raw),
        "inputSha256": sha(raw),
        "cacheTag": cache_tag,
        "boundaries": manifest_rows,
        "outputIndexBytes": len(rewritten.encode("utf-8")),
        "outputIndexSha256": sha(rewritten.encode("utf-8")),
        "nonEmptyInlineScriptsRemaining": 0,
        "behavioralRewrite": False,
    }
    if not dry_run:
        index.write_text(rewritten, encoding="utf-8")
    return result


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--index", type=Path, required=True)
    parser.add_argument("--output-dir", type=Path)
    parser.add_argument("--cache-tag", required=True)
    parser.add_argument("--manifest", type=Path)
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()
    index = args.index.resolve()
    output_dir = (args.output_dir or index.parent).resolve()
    output_dir.mkdir(parents=True, exist_ok=True)
    result = extract(index, output_dir, args.cache_tag, args.dry_run)
    if args.manifest:
        args.manifest.parent.mkdir(parents=True, exist_ok=True)
        args.manifest.write_text(json.dumps(result, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(json.dumps(result, indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
