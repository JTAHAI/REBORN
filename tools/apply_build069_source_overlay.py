#!/usr/bin/env python3
"""Apply and verify the Build 069 source overlay to a REBORN checkout."""

from __future__ import annotations

import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import tempfile
import zipfile

# This is the exact archive stored on the GitHub branch. The stronger checks below
# also validate ZIP CRC, manifest schema, path safety, file sizes and every
# extracted file SHA-256 before the workflow is allowed to commit anything.
EXPECTED_ARCHIVE_SHA256 = "f5f4de66bed7e339ce96a5eabb81f453ce3d4161dd6787f3118cc590fb190302"
DEFAULT_ARCHIVE = Path("source-overlays/REBORN_BUILD069_SOURCE_OVERLAY.zip")
MANIFEST_NAME = "BUILD069_SOURCE_OVERLAY_MANIFEST.json"


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def safe_destination(root: Path, member: str) -> Path:
    destination = (root / member).resolve()
    try:
        destination.relative_to(root.resolve())
    except ValueError as exc:
        raise RuntimeError(f"Unsafe overlay member: {member}") from exc
    return destination


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--archive", type=Path, default=DEFAULT_ARCHIVE)
    parser.add_argument("--root", type=Path, default=Path(__file__).resolve().parents[1])
    parser.add_argument("--check-only", action="store_true")
    args = parser.parse_args()

    root = args.root.resolve()
    archive = (root / args.archive).resolve() if not args.archive.is_absolute() else args.archive.resolve()
    if not archive.is_file():
        raise FileNotFoundError(archive)

    archive_sha = sha256_file(archive)
    if archive_sha != EXPECTED_ARCHIVE_SHA256:
        raise RuntimeError(f"Overlay SHA-256 mismatch: {archive_sha}")

    with zipfile.ZipFile(archive) as bundle:
        bad_member = bundle.testzip()
        if bad_member is not None:
            raise RuntimeError(f"Overlay ZIP CRC validation failed: {bad_member}")
        names = bundle.namelist()
        if MANIFEST_NAME not in names:
            raise RuntimeError("Overlay manifest is missing")
        for name in names:
            safe_destination(root, name)
        manifest = json.loads(bundle.read(MANIFEST_NAME))
        if manifest.get("schema") != "reborn-build069-github-overlay-v2":
            raise RuntimeError("Unexpected overlay schema")

        if not args.check_only:
            for record in manifest["files"]:
                name = record["path"]
                destination = safe_destination(root, name)
                destination.parent.mkdir(parents=True, exist_ok=True)
                with bundle.open(name) as source, tempfile.NamedTemporaryFile(
                    dir=destination.parent, delete=False
                ) as temporary:
                    shutil.copyfileobj(source, temporary)
                    temporary_path = Path(temporary.name)
                os.replace(temporary_path, destination)

    failures: list[str] = []
    for record in manifest["files"]:
        path = safe_destination(root, record["path"])
        if not path.is_file():
            failures.append(f"missing: {record['path']}")
            continue
        if path.stat().st_size != record["bytes"]:
            failures.append(f"size: {record['path']}")
            continue
        if sha256_file(path) != record["sha256"]:
            failures.append(f"sha256: {record['path']}")

    if failures:
        raise RuntimeError("Overlay verification failed:\n" + "\n".join(failures))

    print(
        json.dumps(
            {
                "status": "passed",
                "archive": str(archive),
                "archiveSha256": archive_sha,
                "filesVerified": len(manifest["files"]),
                "checkOnly": args.check_only,
            },
            indent=2,
        )
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
