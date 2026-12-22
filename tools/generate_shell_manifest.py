#!/usr/bin/env python3
"""Generate the deterministic complete-shell inventory consumed by sw.js."""
from __future__ import annotations
import argparse, hashlib, json, mimetypes, re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PLAY = ROOT / 'src' / 'website' / 'play'
RUNTIME = '0.65.0-full-map-p068'
PASS = 59
BUILD = 68
EXCLUDE = {'sw.js', 'shell-manifest.json', 'release-source.json'}
STREAMED_PREFIXES = ('assets/worlds/north-berwick/full-map/',)

def sha(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()

def kind(path: str) -> str:
    suffix = Path(path).suffix.lower().lstrip('.')
    if suffix in {'json', 'webmanifest'}: return 'json'
    if suffix == 'glb': return 'model'
    if suffix in {'js','css','html','svg','png','jpg','jpeg','webp','ico','md','txt'}: return suffix
    return 'binary'

def canonical(value) -> bytes:
    return (json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(',', ':')) + '\n').encode('utf-8')

def stamped_worker(source: str, generation: str) -> str:
    # sw.js is excluded from the inventory, so this cannot create a hash cycle.
    source = re.sub(r'^/\* Shell generation: [^\r\n]* \*/\r?\n', '', source, flags=re.MULTILINE)
    return f'/* Shell generation: {generation} */\n' + source

def build(play: Path) -> dict:
    assets = []
    for file in sorted((p for p in play.rglob('*') if p.is_file()), key=lambda p: p.relative_to(play).as_posix().encode('utf-8')):
        rel = file.relative_to(play).as_posix()
        if rel in EXCLUDE or rel.startswith(STREAMED_PREFIXES) or rel.endswith('/.DS_Store') or '/__pycache__/' in f'/{rel}/':
            continue
        data = file.read_bytes()
        assets.append({'path': rel, 'bytes': len(data), 'sha256': sha(data), 'kind': kind(rel)})
    inventory_hash = sha(canonical(assets))
    return {
        'schema': 'reborn-offline-shell-manifest-v1',
        'runtime': RUNTIME,
        'pass': PASS,
        'build': BUILD,
        'generation': inventory_hash[:20],
        'cacheName': f'pass59-full-map-{inventory_hash[:20]}',
        'inventorySha256': inventory_hash,
        'entry': 'index.html',
        'assetCount': len(assets),
        'totalBytes': sum(item['bytes'] for item in assets),
        'assets': assets,
        'policy': {
            'completeStaticShell': True,
            'preserveSaveData': True,
            'explicitRepair': True,
            'allTabsIdleActivation': True,
            'previousGenerationFallback': True,
            'automaticSaveReset': False,
            'automaticReloadDuringDrive': False,
            'maximumRetainedGenerations': 2,
            'explicitRollback': True,
            'returnToCurrent': True,
            'controlPointerSeparateFromGenerations': True,
            'cacheClearSeparatedFromSaveDelete': True,
            'localStorageMutation': False,
        },
        'excludedGeneratedFiles': sorted(EXCLUDE),
        'streamedPackages': [{'prefix': prefix, 'installationPrefetch': False, 'offlineAvailability': 'browser HTTP cache only; an initial network connection is required'} for prefix in STREAMED_PREFIXES],
    }

def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument('--play', type=Path, default=PLAY)
    parser.add_argument('--output', type=Path)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    play = args.play.resolve()
    target = (args.output or play / 'shell-manifest.json').resolve()
    manifest = build(play)
    text = json.dumps(manifest, ensure_ascii=False, indent=2, sort_keys=False) + '\n'
    worker = play / 'sw.js'
    worker_source = worker.read_text(encoding='utf-8')
    worker_text = stamped_worker(worker_source, manifest['generation'])
    if args.check:
        if not target.exists() or target.read_text(encoding='utf-8') != text:
            raise SystemExit('offline shell manifest is stale')
        if worker_source != worker_text:
            raise SystemExit('service worker shell-generation stamp is stale')
    else:
        target.write_text(text, encoding='utf-8')
        if worker_source != worker_text:
            worker.write_text(worker_text, encoding='utf-8')
    print(json.dumps({'path': str(target), 'assets': manifest['assetCount'], 'bytes': manifest['totalBytes'], 'generation': manifest['generation'], 'inventorySha256': manifest['inventorySha256']}, indent=2))
    return 0

if __name__ == '__main__':
    raise SystemExit(main())
