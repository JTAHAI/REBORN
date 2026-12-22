#!/usr/bin/env python3
"""Validate current full-map source or restored package; never assert GA status."""
from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path
import subprocess

from download_full_map import parse_index, valid_relative_path, verify_files

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT/'src/website'
PLAY = SITE/'play'
MAP = PLAY/'assets/worlds/north-berwick/full-map'


def run(source_only=False):
    config = json.loads((ROOT/'release-config.json').read_text())
    assert config['runtime'] == '0.65.0-full-map-p068'
    for relative in ['release.json', 'play/release.json']:
        assert json.loads((SITE/relative).read_text())['runtime'] == config['runtime'], relative
    scripts = sorted(PLAY.glob('*.js'))
    for script in scripts:
        subprocess.run(['node', '--check', str(script)], check=True, capture_output=True)
    inventory = parse_index((MAP/'file-index.json').read_bytes())
    files = {row['path']: row for row in inventory['files']}
    manifest = json.loads((MAP/'manifest.json').read_text())
    assert manifest['version'] == inventory['version']
    assert manifest['total_buildings'] == 2748
    assert len(manifest['assets']) == 906
    assert len({tile['path'] for tile in manifest['assets']}) == 906
    for tile in manifest['assets']:
        relative = valid_relative_path(tile['path'])
        assert relative in files, relative
        assert tile['bytes'] == files[relative]['bytes'], relative
        assert len(tile['bounds']) == 6, relative
    def check_height_descriptor(value):
        if isinstance(value, dict):
            if 'path' in value:
                relative = valid_relative_path(value['path'])
                assert relative in files, relative
                assert value['width']*value['height']*2 == files[relative]['bytes'], relative
            else:
                for child in value.values():
                    check_height_descriptor(child)
        elif isinstance(value, list):
            for child in value:
                check_height_descriptor(child)
    check_height_descriptor(manifest['heightfields'])
    boundaries = json.loads((PLAY/'contracts/source-boundaries-contract.json').read_text())
    for row in boundaries['modules']:
        p = PLAY/row['file']
        assert hashlib.sha256(p.read_bytes()).hexdigest() == row['currentModuleSha256'], row['file']
    for row in boundaries['extensions']:
        assert hashlib.sha256((PLAY/row['file']).read_bytes()).hexdigest() == row['sha256'], row['file']
    if source_only:
        # The metadata and public offer stay in Git; binary scene data is optional
        # for source checks and mandatory for the complete package check below.
        selected = [row for row in inventory['files'] if row['path'] in {
            'CREDITS.md', 'RUNTIME.md', 'manifest.json',
            'sources/North_Berwick_OSM_Derived_Source_R1.zip'} or row['path'].startswith('licenses/')]
        result = verify_files({'files': selected, 'totalBytes': sum(row['bytes'] for row in selected)}, MAP)
        assert result['complete'], result
    else:
        for index, directory in [(inventory, MAP),
                                 (parse_index((ROOT/'baseline/omitted-site-files.json').read_bytes()), SITE)]:
            result = verify_files(index, directory)
            assert result['complete'], result
    report = {'status': 'passed', 'runtime': config['runtime'], 'scope': 'source' if source_only else 'restored full website package',
              'javascriptFilesChecked': len(scripts), 'mapFilesDeclared': len(inventory['files']),
              'mapGeometryFiles': len(manifest['assets']), 'buildingFootprints': manifest['total_buildings'],
              'gaClaim': False, 'physicalDeviceCertification': False, 'ownerVisualAcceptance': False}
    print(json.dumps(report, indent=2))
    return report


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source-only', action='store_true')
    run(parser.parse_args().source_only)
