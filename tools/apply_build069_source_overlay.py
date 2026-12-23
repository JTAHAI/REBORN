#!/usr/bin/env python3
"""Recover, apply, and verify the Build 069 source overlay."""

from __future__ import annotations

import argparse
import binascii
import hashlib
import json
import os
from pathlib import Path
import shutil
import struct
import tempfile
import zipfile
import zlib

EXPECTED_STORED_SHA256 = "f5f4de66bed7e339ce96a5eabb81f453ce3d4161dd6787f3118cc590fb190302"
DEFAULT_ARCHIVE = Path("source-overlays/REBORN_BUILD069_SOURCE_OVERLAY.zip")
MANIFEST_NAME = "BUILD069_SOURCE_OVERLAY_MANIFEST.json"
LOCAL_HEADER = b"PK\x03\x04"


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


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


def recover_local_entries(payload: bytes) -> tuple[dict[str, bytes], list[str]]:
    """Recover independently valid local ZIP records without trusting the central directory."""
    recovered: dict[str, bytes] = {}
    rejected: list[str] = []
    cursor = 0
    while True:
        position = payload.find(LOCAL_HEADER, cursor)
        if position < 0:
            break
        cursor = position + 4
        if position + 30 > len(payload):
            break
        try:
            (
                signature,
                _version,
                flags,
                method,
                _mtime,
                _mdate,
                expected_crc,
                compressed_size,
                uncompressed_size,
                name_length,
                extra_length,
            ) = struct.unpack_from("<IHHHHHIIIHH", payload, position)
        except struct.error:
            continue
        if signature != 0x04034B50 or flags & 0x08:
            rejected.append(f"unsupported-record@{position}")
            continue
        name_start = position + 30
        data_start = name_start + name_length + extra_length
        data_end = data_start + compressed_size
        if data_end > len(payload):
            rejected.append(f"truncated-record@{position}")
            continue
        try:
            name = payload[name_start : name_start + name_length].decode("utf-8")
            safe_destination(Path("."), name)
            compressed = payload[data_start:data_end]
            if method == 0:
                value = compressed
            elif method == 8:
                value = zlib.decompress(compressed, -15)
            else:
                rejected.append(f"{name}:unsupported-method-{method}")
                continue
            actual_crc = binascii.crc32(value) & 0xFFFFFFFF
            if len(value) != uncompressed_size or actual_crc != expected_crc:
                rejected.append(f"{name}:size-or-crc")
                continue
            recovered[name] = value
            cursor = data_end
        except Exception as exc:  # Continue scanning at the next local signature.
            rejected.append(f"record@{position}:{type(exc).__name__}")
    return recovered, rejected


def read_entries(archive: Path) -> tuple[dict[str, bytes], str, list[str]]:
    payload = archive.read_bytes()
    stored_sha = sha256_bytes(payload)
    if stored_sha != EXPECTED_STORED_SHA256:
        raise RuntimeError(f"Stored overlay SHA-256 mismatch: {stored_sha}")
    try:
        with zipfile.ZipFile(archive) as bundle:
            bad_member = bundle.testzip()
            if bad_member is not None:
                raise RuntimeError(f"ZIP CRC failure: {bad_member}")
            return ({name: bundle.read(name) for name in bundle.namelist()}, "central-directory", [])
    except zipfile.BadZipFile:
        recovered, rejected = recover_local_entries(payload)
        return recovered, "local-record-recovery", rejected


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

    entries, recovery_mode, rejected = read_entries(archive)
    if MANIFEST_NAME not in entries:
        raise RuntimeError(
            f"Overlay manifest is unavailable; recovered={len(entries)} rejected={len(rejected)}"
        )
    manifest = json.loads(entries[MANIFEST_NAME])
    if manifest.get("schema") != "reborn-build069-github-overlay-v2":
        raise RuntimeError("Unexpected overlay schema")

    missing: list[str] = []
    invalid: list[str] = []
    for record in manifest["files"]:
        name = record["path"]
        value = entries.get(name)
        if value is None:
            missing.append(name)
            continue
        if len(value) != record["bytes"] or sha256_bytes(value) != record["sha256"]:
            invalid.append(name)
            continue
        if not args.check_only:
            destination = safe_destination(root, name)
            destination.parent.mkdir(parents=True, exist_ok=True)
            with tempfile.NamedTemporaryFile(dir=destination.parent, delete=False) as temporary:
                temporary.write(value)
                temporary_path = Path(temporary.name)
            os.replace(temporary_path, destination)

    if missing or invalid:
        diagnostic = {
            "recoveryMode": recovery_mode,
            "entriesRecovered": len(entries),
            "recordsRejected": rejected[:20],
            "missing": missing,
            "invalid": invalid,
        }
        raise RuntimeError("Overlay verification incomplete:\n" + json.dumps(diagnostic, indent=2))

    post_failures: list[str] = []
    for record in manifest["files"]:
        path = safe_destination(root, record["path"])
        if not path.is_file() or path.stat().st_size != record["bytes"] or sha256_file(path) != record["sha256"]:
            post_failures.append(record["path"])
    if post_failures:
        raise RuntimeError("Post-write verification failed:\n" + "\n".join(post_failures))

    print(json.dumps({
        "status": "passed",
        "recoveryMode": recovery_mode,
        "entriesVerified": len(manifest["files"]),
        "recordsRejected": len(rejected),
        "checkOnly": args.check_only,
    }, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
