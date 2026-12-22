#!/usr/bin/env python3
"""Restore the exact published static map using a committed SHA-256 inventory.

The default inventory is fetched over verified HTTPS and must match the copy in
this checkout. --plan and --verify-only never use the network. --local-index
allows the separate, committed historical-artifact inventory to be restored
without requiring that inventory to be published on the server.
"""
from __future__ import annotations

import argparse
import concurrent.futures
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import re
import ssl
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
MAP_ROOT = ROOT / 'src/website/play/assets/worlds/north-berwick/full-map'
DEFAULT_BASE = 'https://reborn.tahai.net/play/assets/worlds/north-berwick/full-map/'
INDEX_LIMIT = 4 * 1024 * 1024
FILE_LIMIT = 25 * 1024 * 1024
TOTAL_LIMIT = 2 * 1024 * 1024 * 1024
FILE_COUNT_LIMIT = 20_000
SCHEMAS = {'north-berwick-runtime-files-v1', 'reborn-static-artifacts-v1'}


class AssetError(ValueError):
    """Invalid inventory, unsafe path, incomplete response, or integrity failure."""


def sha_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open('rb') as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b''):
            digest.update(chunk)
    return digest.hexdigest()


def valid_relative_path(value: object) -> str:
    if not isinstance(value, str) or not value or len(value) > 512:
        raise AssetError('Inventory path must be a nonempty relative path.')
    if not re.fullmatch(r'[A-Za-z0-9._/-]+', value):
        raise AssetError(f'Unsupported or encoded path: {value!r}')
    if value.startswith('/') or any(part in {'', '.', '..'} for part in value.split('/')):
        raise AssetError(f'Unsafe relative path: {value!r}')
    if PurePosixPath(value).as_posix() != value:
        raise AssetError(f'Noncanonical path: {value!r}')
    return value


def validate_base(value: str) -> str:
    try:
        parsed = urllib.parse.urlsplit(value)
        port = parsed.port
    except ValueError as error:
        raise AssetError('Invalid asset base URL.') from error
    if (parsed.scheme != 'https' or not parsed.hostname or parsed.username is not None
            or parsed.password is not None or port not in (None, 443)
            or parsed.query or parsed.fragment):
        raise AssetError('Asset base must be an HTTPS URL without credentials, query, or fragment.')
    if any(ord(char) < 33 or ord(char) > 126 for char in parsed.netloc):
        raise AssetError('Asset origin must use an ASCII hostname.')
    path = parsed.path or '/'
    if path != '/':
        valid_relative_path(path.strip('/'))
        if not path.startswith('/') or path.startswith('//'):
            raise AssetError('Invalid asset base path.')
    return urllib.parse.urlunsplit(('https', parsed.netloc, path.rstrip('/') + '/', '', ''))


def asset_url(base: str, relative: str) -> str:
    return validate_base(base) + urllib.parse.quote(valid_relative_path(relative), safe='/._-')


def check_response_url(base: str, value: str) -> None:
    allowed, actual = urllib.parse.urlsplit(validate_base(base)), urllib.parse.urlsplit(value)
    if (actual.scheme != 'https' or actual.netloc != allowed.netloc or actual.username is not None
            or actual.password is not None or actual.query or actual.fragment
            or not actual.path.startswith(allowed.path)):
        raise AssetError('Asset response or redirect left the approved HTTPS package.')
    valid_relative_path(actual.path[len(allowed.path):])


class PackageRedirectHandler(urllib.request.HTTPRedirectHandler):
    def __init__(self, base: str):
        self.base = validate_base(base)

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        check_response_url(self.base, newurl)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def make_opener(base: str):
    # Uses the platform trust store (including SSL_CERT_FILE when configured).
    # No certificate, hostname, or TLS verification is disabled.
    context = ssl.create_default_context()
    return urllib.request.build_opener(
        urllib.request.HTTPSHandler(context=context), PackageRedirectHandler(base))


def reject_duplicate_keys(items):
    result = {}
    for key, value in items:
        if key in result:
            raise AssetError(f'Duplicate inventory key: {key}')
        result[key] = value
    return result


def parse_index(raw: bytes) -> dict:
    if len(raw) > INDEX_LIMIT:
        raise AssetError('Inventory exceeds its size limit.')
    try:
        index = json.loads(raw, object_pairs_hook=reject_duplicate_keys)
    except (ValueError, UnicodeError) as error:
        raise AssetError(f'Invalid inventory JSON: {error}') from error
    if not isinstance(index, dict) or index.get('schema') not in SCHEMAS:
        raise AssetError('Unsupported static-file inventory schema.')
    if not isinstance(index.get('version'), str) or not index['version']:
        raise AssetError('Inventory version is required.')
    files = index.get('files')
    if not isinstance(files, list) or not 0 < len(files) <= FILE_COUNT_LIMIT:
        raise AssetError('Inventory file count is outside the supported limit.')
    seen = set()
    total = 0
    for item in files:
        if not isinstance(item, dict):
            raise AssetError('Every inventory entry must be an object.')
        relative = valid_relative_path(item.get('path'))
        if relative.casefold() in seen or relative == 'file-index.json':
            raise AssetError(f'Duplicate, case-colliding, or self-referential file: {relative}')
        seen.add(relative.casefold())
        size = item.get('bytes')
        if type(size) is not int or not 0 <= size < FILE_LIMIT:
            raise AssetError(f'File size exceeds the individual static-host limit: {relative}')
        if not isinstance(item.get('sha256'), str) or not re.fullmatch(r'[0-9a-f]{64}', item['sha256']):
            raise AssetError(f'Invalid SHA-256 value: {relative}')
        total += size
    if type(index.get('totalBytes')) is not int or index['totalBytes'] != total or total > TOTAL_LIMIT:
        raise AssetError('Inventory total does not match file sizes or exceeds the package limit.')
    return index


def destination_path(root: Path, relative: str) -> Path:
    relative = valid_relative_path(relative)
    root = Path(root).absolute()
    if root.is_symlink():
        raise AssetError('Destination directory must not be a symbolic link.')
    canonical = root.resolve()
    target = canonical.joinpath(*relative.split('/'))
    current = canonical
    for part in relative.split('/'):
        current = current / part
        if current.is_symlink():
            raise AssetError(f'Destination contains a symbolic link: {relative}')
    if not target.resolve().is_relative_to(canonical):
        raise AssetError(f'Destination leaves its package: {relative}')
    return target


def file_matches(target: Path, item: dict) -> bool:
    return target.is_file() and target.stat().st_size == item['bytes'] and sha_file(target) == item['sha256']


def verify_files(index: dict, root: Path) -> dict:
    missing, invalid = [], []
    valid = 0
    for item in index['files']:
        target = destination_path(root, item['path'])
        if not target.is_file():
            missing.append(item['path'])
        elif not file_matches(target, item):
            invalid.append(item['path'])
        else:
            valid += 1
    return {'files': len(index['files']), 'valid': valid, 'missing': missing, 'invalid': invalid,
            'totalBytes': index['totalBytes'], 'complete': not missing and not invalid}


def request_for(url: str):
    return urllib.request.Request(url, headers={
        'User-Agent': 'REBORN-static-source-restorer/1', 'Accept-Encoding': 'identity'})


def read_remote_index(base: str, opener) -> bytes:
    with opener.open(request_for(asset_url(base, 'file-index.json')), timeout=35) as response:
        check_response_url(base, response.geturl())
        data = response.read(INDEX_LIMIT + 1)
    if len(data) > INDEX_LIMIT:
        raise AssetError('Remote inventory exceeds its size limit.')
    return data


def download_one(item: dict, root: Path, base: str, opener) -> str:
    target = destination_path(root, item['path'])
    if file_matches(target, item):
        return 'cached'
    target.parent.mkdir(parents=True, exist_ok=True)
    # Recheck after creating parent directories and before replacing a file.
    target = destination_path(root, item['path'])
    temporary = None
    try:
        with opener.open(request_for(asset_url(base, item['path'])), timeout=35) as response:
            check_response_url(base, response.geturl())
            length = response.headers.get('Content-Length')
            if length is not None and int(length) != item['bytes']:
                raise AssetError(f'Unexpected response length for {item["path"]}')
            digest, count = hashlib.sha256(), 0
            with tempfile.NamedTemporaryFile(prefix='.reborn-download-', dir=target.parent, delete=False) as stream:
                temporary = Path(stream.name)
                for block in iter(lambda: response.read(1024 * 1024), b''):
                    count += len(block)
                    if count > item['bytes'] or count >= FILE_LIMIT:
                        raise AssetError(f'Response exceeds declared size: {item["path"]}')
                    digest.update(block)
                    stream.write(block)
            if count != item['bytes'] or digest.hexdigest() != item['sha256']:
                raise AssetError(f'Size or SHA-256 mismatch: {item["path"]}')
        target = destination_path(root, item['path'])
        os.replace(temporary, target)
        temporary = None
        return 'downloaded'
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)


def download_with_retry(item: dict, root: Path, base: str, opener) -> str:
    for attempt in range(3):
        try:
            return download_one(item, root, base, opener)
        except urllib.error.HTTPError as error:
            if error.code not in {408, 429, 500, 502, 503, 504} or attempt == 2:
                raise
        except (urllib.error.URLError, TimeoutError, ConnectionError):
            if attempt == 2:
                raise
        time.sleep(.5 * (attempt + 1))
    raise AssetError('Download retry limit reached.')


def print_summary(report: dict, version: str, destination: Path) -> None:
    print(json.dumps({'version': version, 'destination': str(destination.resolve()),
                     **{k: v for k, v in report.items() if k not in {'missing', 'invalid'}},
                     'missingFiles': len(report['missing']), 'invalidFiles': len(report['invalid']),
                     'examples': (report['missing'] + report['invalid'])[:12]}, indent=2))


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--index', type=Path, default=MAP_ROOT / 'file-index.json', help='Committed inventory that pins every restored byte.')
    parser.add_argument('--base-url', default=DEFAULT_BASE)
    parser.add_argument('--destination', type=Path, default=MAP_ROOT)
    parser.add_argument('--workers', type=int, default=4, choices=range(1, 9), metavar='1..8')
    parser.add_argument('--local-index', action='store_true', help='Use the committed inventory without fetching a remote file-index.json; assets still use verified HTTPS.')
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--verify-only', action='store_true', help='Verify local files and hashes without network access; exit 1 if incomplete.')
    mode.add_argument('--plan', action='store_true', help='Show local completeness and download requirements without accessing the network.')
    args = parser.parse_args(argv)
    try:
        raw = args.index.read_bytes()
        index, base = parse_index(raw), validate_base(args.base_url)
        report = verify_files(index, args.destination)
        print_summary(report, index['version'], args.destination)
        if args.plan:
            return 0
        if args.verify_only:
            return 0 if report['complete'] else 1
        if report['complete']:
            return 0
        opener = make_opener(base)
        if not args.local_index:
            remote = read_remote_index(base, opener)
            if hashlib.sha256(remote).digest() != hashlib.sha256(raw).digest():
                raise AssetError('Published inventory differs from this checkout. Use the matching source revision; the pinned index was not overwritten.')
        wanted = set(report['missing'] + report['invalid'])
        pending = [item for item in index['files'] if item['path'] in wanted]
        completed = 0
        with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as pool:
            jobs = {pool.submit(download_with_retry, item, args.destination, base, opener): item for item in pending}
            try:
                for job in concurrent.futures.as_completed(jobs):
                    job.result()
                    completed += 1
                    if completed % 25 == 0 or completed == len(pending):
                        print(f'Verified {completed}/{len(pending)} restored files.', flush=True)
            except Exception:
                for job in jobs:
                    job.cancel()
                raise
        final = verify_files(index, args.destination)
        print_summary(final, index['version'], args.destination)
        return 0 if final['complete'] else 1
    except (AssetError, OSError, urllib.error.URLError, ValueError) as error:
        print(f'RESTORE ERROR: {error}', file=sys.stderr)
        return 2


if __name__ == '__main__':
    raise SystemExit(main())
