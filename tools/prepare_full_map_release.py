#!/usr/bin/env python3
"""Prepare the North Berwick R1 release from the user's verified Pass 58 source.

Historical audit images and earlier release archives remain historical evidence.
The full map streams separately from the bounded offline game shell.
"""
from pathlib import Path
import hashlib
import json
import re
import subprocess

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT / 'src/website'
PLAY = SITE / 'play'
RUNTIME = '0.65.0-full-map-p068'
CACHE = 'f59fullmap68'
OLD = '0.64.0-world-atmosphere-p067'

def dump(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n')

def identity(text):
    text = text.replace(OLD, RUNTIME).replace('0\\.64\\.0-world-atmosphere-p067', '0\\.65\\.0-full-map-p068')
    text = text.replace('f58atmosphere67', CACHE).replace('pass58-world-atmosphere-', 'pass59-full-map-')
    text = re.sub(r'(\bPASS\s*=\s*)58\b', r'\g<1>59', text)
    text = re.sub(r'(\bBUILD\s*=\s*)67\b', r'\g<1>68', text)
    text = re.sub(r'([\"\']?\bpass[\"\']?\s*:\s*)58\b', r'\g<1>59', text)
    text = re.sub(r'([\"\']?\bbuild[\"\']?\s*:\s*)67\b', r'\g<1>68', text)
    text = text.replace('Build 067', 'Build 068').replace('BUILD 067', 'BUILD 068')
    text = text.replace('.pass!==58', '.pass!==59').replace('.build!==67', '.build!==68').replace('.build||67', '.build||68')
    return text

def prepare():
    # Active contracts are a matched generation. Historical pixel evidence is
    # deliberately not relabeled as a new rendering acceptance result.
    changed = []
    for p in PLAY.rglob('*'):
        if not p.is_file() or p.suffix not in {'.js', '.json', '.html', '.webmanifest'}:
            continue
        rel = p.relative_to(PLAY).as_posix()
        if rel.startswith(('audit/', 'assets/worlds/north-berwick/full-map/')) or p.name == 'release-source.json':
            continue
        before = p.read_text(); after = identity(before)
        if before != after:
            p.write_text(after); changed.append(rel)

    for p in SITE.rglob('*.html'):
        if PLAY in p.parents:
            continue
        before = p.read_text(); after = before.replace('f58atmosphere67', CACHE)
        if before != after:
            p.write_text(after)

    generator = ROOT / 'tools/generate_shell_manifest.py'
    generator.write_text(identity(generator.read_text()).replace('PASS = 58', 'PASS = 59').replace('BUILD = 67', 'BUILD = 68'))
    sw = PLAY / 'sw.js'
    text = sw.read_text().replace("importScripts('./offline-shell.js');", "importScripts('./offline-shell.js?v=" + CACHE + "');")
    if 'Full map release: Build 068.' not in text:
        text = '/* Full map release: Build 068. Survey tiles stream outside shell installation. */\n' + text
    sw.write_text(text)
    index = PLAY / 'index.html'; text = index.read_text()
    for name in ['full-map-collision.js', 'full-map-runtime.js']:
        text = text.replace('./' + name + '"', './' + name + '?v=' + CACHE + '"')
    index.write_text(text)

    config = json.loads((ROOT / 'release-config.json').read_text())
    config.update(runtime=RUNTIME, **{'pass':59, 'build':68, 'cacheTag':CACHE, 'prefix':'REBORN-PASS-59-NORTH-BERWICK-FULL-MAP'})
    dump(ROOT / 'release-config.json', config)
    package = json.loads((ROOT / 'package.json').read_text())
    package.update(name='reborn-pass-59-north-berwick-full-map', version='0.65.0', description='99.5 REBORN full North Berwick R1 terrain and map integration')
    package['scripts']['test:full-map'] = 'node tests/full-map-collision.test.cjs'
    dump(ROOT / 'package.json', package)

    map_root = PLAY / 'assets/worlds/north-berwick/full-map'
    map_manifest = json.loads((map_root / 'manifest.json').read_text())
    baseline = json.loads((ROOT / 'baseline/upload-comparison.json').read_text())
    baseline.update(runtime=OLD, **{'pass':58, 'build':67})
    for path in [SITE / 'release.json', PLAY / 'release.json']:
        release = json.loads(path.read_text())
        release.update(game=RUNTIME, runtime=RUNTIME, version=RUNTIME, **{'pass':59, 'build':68, 'cacheTag':CACHE})
        release.update(packageSource='User-supplied Pass 58 full website plus North Berwick Map R1; native renderer adapter, tiled terrain, preserved OSM junctions and exact footprint collisions.',
                       previousRelease=OLD, sourceBaseline=baseline,
                       northBerwickWorldSha256=hashlib.sha256((PLAY / 'assets/worlds/north-berwick/world.json').read_bytes()).hexdigest(),
                       standaloneZip=None, archivedStandaloneZip='REBORN-PASS-58-WORLD-ATMOSPHERE-Standalone.zip',
                       sourceConsolidationStatus='Canonical website source with a separately streamed, reusable map package.',
                       reproducibleBuildStatus='Source and asset inventory accompany this release; prior two-build and pixel-baseline claims apply to Pass 58 only.',
                       gaReadinessStatus='Playable release; focused full-map engineering checks are recorded separately. Owner visual acceptance and physical-device performance remain unmeasured.',
                       completedThisPass=['North Berwick Map R1 integration'],
                       fullMap={'manifest':'/play/assets/worlds/north-berwick/full-map/manifest.json', 'version':map_manifest['version'],
                                'coverageKm2':98.800408, 'buildings':2748, 'geometryFiles':len(map_manifest['assets']),
                                'terrainYear':2022, 'aerialImageryYear':2025, 'downtownGridMeters':0.5, 'regionalGridMeters':4,
                                'loading':'same-origin tiles streamed around the car', 'offline':'core shell retained; uncached detailed map areas require a connection',
                                'physics':'retained horizontal fixed-step simulation with terrain-following presentation and modeled road-deck contact',
                                'sourceOffer':'/play/assets/worlds/north-berwick/full-map/sources/North_Berwick_OSM_Derived_Source_R1.zip',
                                'validation':'/full-map/verification.json'})
        dump(path, release)

    manifest = json.loads((PLAY / 'manifest.webmanifest').read_text())
    manifest.update(name='99½ REBORN — North Berwick Full Map', short_name='REBORN 068', start_url='./?build=' + CACHE)
    dump(PLAY / 'manifest.webmanifest', manifest)

    # Preserve the memorial; only the current release callouts change.
    home = SITE / 'index.html'; text = identity(home.read_text())
    text = text.replace('BUILD 068 · BLACKWATER COHERENCE', 'BUILD 068 · NORTH BERWICK FULL MAP')
    text = text.replace('<b>BLACKWATER COHERENCE</b>', '<b>NORTH BERWICK FULL MAP</b>')
    text = text.replace('Every retained Blackwater chapter and standalone activity now carries distinct deterministic production presentation. Saves remain local.',
                        'Drive the full North Berwick map with 2022 terrain, 2,748 buildings, mapped roads and aerial detail. Nearby scenery streams as you drive. Saves remain local.')
    text = text.replace('<a download href="/downloads/REBORN-PASS-58-WORLD-ATMOSPHERE-Standalone.zip">Download the game ZIP</a>',
                        '<a href="/full-map/">The full map &amp; sources</a>')
    text = re.sub(r'<section aria-labelledby="current-build-title".*?</section>',
                  '<section aria-labelledby="current-build-title" class="current-build" id="current-build"><div class="page-width"><header class="build-heading" data-reveal><div><p class="eyebrow">03 / CURRENT ROADS</p><h2 id="current-build-title">The whole town. A road for Buttercup.</h2><p>North Berwick now uses the complete R1 reconstruction: hills and riverbanks from 2022 elevation data, 2,748 buildings, mapped roads, railway, water and woodland. The village has finer terrain and aerial detail, with scenery loading around your drive.</p><p><a class="button" href="/play/?build=' + CACHE + '">Drive North Berwick ↗</a> <a href="/full-map/">Explore the map and its sources</a></p><p>Blackwater, story activities, the garage and your local saves remain part of Reborn.</p></div></header></div></section>', text, count=1, flags=re.S)
    home.write_text(text)

    history_path = SITE / 'roadmap/build-history.json'
    history = json.loads(history_path.read_text())
    history.update(version=RUNTIME, build='068')
    history['history'] = [{'build':'068', 'pass':59, 'name':'North Berwick Full Map', 'notes':'Complete R1 terrain and scenery stream inside the existing driving game; preserved OSM junctions, precise footprint collisions and terrain-following presentation.'}] + [e for e in history.get('history',[]) if str(e.get('build')) != '068']
    dump(history_path, history)

    note = f'''99½ REBORN — Pass 59 / Build 068
Runtime: {RUNTIME}
Baseline: user-supplied Pass 58 full website, all 351 files verified against the saved release.

North Berwick R1 is integrated into the existing renderer and game. The full
98.8 km² town has streamed terrain, 2,748 buildings, mapped roads, water,
railway and vegetation. Downtown terrain reaches a 0.5 m sample grid;
regional terrain reaches 4 m, with coarser distance levels. These sample
spacings are not claims of surveyed horizontal accuracy.

The original fixed-step horizontal vehicle simulation, car, Blackwater,
story activities, input modes, memories and local save keys are retained.
Car presentation follows ground and modeled road decks. This is not a
replacement suspension or 3D rigid-body physics engine.

Detailed map files load from this site on demand. The bounded game shell is
cached separately; an initial connection is needed for uncached map areas.
The Pass 58 standalone ZIP remains an explicitly historical archive.

Public sources, distinctions and licenses: /full-map/
Engineering verification: /full-map/verification.json
Older audit pages and pixel baselines describe their original passes.
Physical hardware performance and owner visual acceptance are not inferred.
'''
    (SITE / 'release-notes.txt').write_text(note)
    (SITE / 'PASS-59-NORTH-BERWICK-FULL-MAP-README.txt').write_text(note)
    (PLAY / 'START-HERE.txt').write_text(note)
    (SITE / 'DEPLOY-README.txt').write_text('Deploy this entire directory as static assets to the existing reborn Worker. Preserve _headers and _redirects. Each file must remain below 25 MiB. Missing assets must return 404. Do not prefetch the full-map directory into the service-worker install.\n')
    print(json.dumps({'runtime':RUNTIME, 'activeFilesUpdated':len(changed), 'mapAssets':len(map_manifest['assets'])}, indent=2))

if __name__ == '__main__':
    prepare()
