#!/usr/bin/env python3
"""Run the current focused engineering checks; historical GA gates are separate."""
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
SUITES = [
    'full-map-collision.test.cjs', 'full-map-loading.test.cjs', 'full-map-update.test.cjs', 'world-state-collision.test.cjs',
    'vertical-slice-contract.test.cjs', 'photo-mode.test.cjs',
    'player-flow.test.cjs', 'save-lifecycle.test.cjs', 'content-controls.test.cjs',
]


def main():
    for suite in SUITES:
        print(f'\nCurrent full-map regression: {suite}', flush=True)
        subprocess.run(['node', str(ROOT/'tests'/suite)], cwd=ROOT, check=True)
    subprocess.run([sys.executable, str(ROOT/'tests/download_full_map_test.py')], cwd=ROOT, check=True)
    subprocess.run([sys.executable, str(ROOT/'tests/shell_manifest_generation_test.py')], cwd=ROOT, check=True)
    subprocess.run([sys.executable, str(ROOT/'tools/verify_full_map_workspace.py'), '--source-only'], cwd=ROOT, check=True)
    print('\nFocused full-map checks passed. No aggregate-GA, device-performance, or owner-acceptance claim is made.')


if __name__ == '__main__':
    main()
