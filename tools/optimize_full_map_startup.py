#!/usr/bin/env python3
"""Create the North Berwick drive-first browser bootstrap without reducing source fidelity.

The generated WebP images are coarse-LOD display proxies only. Detailed terrain keeps
referencing the original 2025 NAIP JPEGs, and every source mesh/height grid is unchanged.
"""
from __future__ import annotations

import hashlib
import json
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
PLAY = ROOT / "src" / "website" / "play"
MAP = PLAY / "assets" / "worlds" / "north-berwick" / "full-map"
TEXTURES = MAP / "textures"
OLD_TAG = "f60street69a"
NEW_TAG = "f60street69b"
MAP_VERSION = "R2-street-fast1-20261222"


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def write_json(path: Path, value: object) -> None:
    temp = path.with_suffix(path.suffix + ".tmp")
    temp.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    temp.replace(path)


def make_proxy(source: Path, destination: Path, maximum: tuple[int, int], quality: int) -> dict:
    with Image.open(source) as image:
        original = image.size
        image = image.convert("RGB")
        image.thumbnail(maximum, Image.Resampling.LANCZOS)
        destination.parent.mkdir(parents=True, exist_ok=True)
        image.save(destination, "WEBP", quality=quality, method=6, exact=True)
        result = {
            "source": source.relative_to(MAP).as_posix(),
            "path": destination.relative_to(MAP).as_posix(),
            "sourceDimensions": list(original),
            "dimensions": list(image.size),
            "bytes": destination.stat().st_size,
            "sha256": sha256(destination),
            "role": "coarse terrain startup proxy; full-resolution source retained for streamed detail",
        }
    return result


def replace_cache_tag() -> list[str]:
    changed: list[str] = []
    roots = [ROOT / "release-config.json", ROOT / "package.json", ROOT / "README.md", ROOT / "CONTINUATION-STATE.md", ROOT / "GA_STATUS.json", ROOT / "docs", ROOT / "src" / "website"]
    allowed = {".html", ".js", ".css", ".json", ".md", ".txt", ".webmanifest"}
    files: list[Path] = []
    for root in roots:
        if root.is_file():
            files.append(root)
        elif root.is_dir():
            files.extend(p for p in root.rglob("*") if p.is_file() and p.suffix.lower() in allowed)
    for path in sorted(set(files)):
        if any(part in {"baseline", "evidence", "artifacts", "build"} for part in path.parts):
            continue
        try:
            text = path.read_text(encoding="utf-8")
        except UnicodeDecodeError:
            continue
        if OLD_TAG not in text:
            continue
        path.write_text(text.replace(OLD_TAG, NEW_TAG), encoding="utf-8")
        changed.append(path.relative_to(ROOT).as_posix())
    return changed


def rebuild_index(version: str) -> dict:
    rows = []
    for path in sorted(MAP.rglob("*")):
        if not path.is_file() or path.name == "file-index.json":
            continue
        rows.append({
            "path": path.relative_to(MAP).as_posix(),
            "bytes": path.stat().st_size,
            "sha256": sha256(path),
        })
    result = {
        "schema": "north-berwick-runtime-files-v1",
        "version": version,
        "files": rows,
        "totalBytes": sum(row["bytes"] for row in rows),
    }
    write_json(MAP / "file-index.json", result)
    return result


def main() -> int:
    downtown = make_proxy(TEXTURES / "downtown_2025.jpg", TEXTURES / "downtown_start.webp", (1280, 1280), 70)
    region = make_proxy(TEXTURES / "region_2025.jpg", TEXTURES / "region_start.webp", (1024, 1366), 68)

    manifest_path = MAP / "manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    prior_version = manifest.get("version")
    manifest["version"] = MAP_VERSION
    manifest["startup_profile"] = {
        "schema": "reborn-north-berwick-drive-first-v1",
        "release": "Build 069 cache revision 1",
        "critical": {
            "heightfield": "region16m",
            "downtownTerrain8mMaximum": 12,
            "regionalTerrain16mMaximum": 6,
            "roadTileMaximum": 2,
            "buildingAndLandmarkBlocking": False,
            "imageBlocking": False,
        },
        "streaming": {
            "connectionAwareConcurrency": True,
            "saveDataConcurrency": 2,
            "twoGConcurrency": 2,
            "threeGConcurrency": 3,
            "defaultConcurrency": 6,
            "detailHeightfieldConcurrency": 2,
        },
        "coarseTextureSubstitution": {
            "downtownSource": "textures/downtown_2025.jpg",
            "downtownProxy": downtown["path"],
            "regionalSource": "textures/region_2025.jpg",
            "regionalProxy": region["path"],
            "sourceFidelityRetained": True,
        },
    }
    write_json(manifest_path, manifest)

    config_path = ROOT / "release-config.json"
    config = json.loads(config_path.read_text(encoding="utf-8"))
    config["cacheTag"] = NEW_TAG
    config.setdefault("fullMap", {})["startupProfile"] = "drive-first-v1"
    config["fullMap"]["mapVersion"] = MAP_VERSION
    write_json(config_path, config)

    changed = replace_cache_tag()
    index = rebuild_index(MAP_VERSION)
    report = {
        "schema": "reborn-north-berwick-startup-optimization-v1",
        "status": "applied",
        "previousMapVersion": prior_version,
        "mapVersion": MAP_VERSION,
        "cacheTag": NEW_TAG,
        "proxyTextures": [downtown, region],
        "cacheTaggedFilesChanged": changed,
        "runtimeFileCount": len(index["files"]),
        "runtimeBytes": index["totalBytes"],
        "sourceTerrainGeometryChanged": False,
        "sourceHeightfieldsChanged": False,
        "sourceAerialsChanged": False,
    }
    write_json(ROOT / "evidence" / "fast-start-optimization.json", report)
    print(json.dumps(report, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
