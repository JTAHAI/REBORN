#!/usr/bin/env python3
"""The shell inventory must invalidate its excluded service worker reliably."""
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

GENERATOR = Path(__file__).resolve().parents[1] / 'tools/generate_shell_manifest.py'


class ShellGenerationTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.play = Path(self.temp.name)
        self.worker = self.play / 'sw.js'
        self.worker.write_text("'use strict';\nself.addEventListener('install', () => {});\n")
        (self.play / 'index.html').write_text('<!doctype html><title>Fixture</title>\n')
        (self.play / 'app.js').write_text('const fixture = 1;\n')

    def run_generator(self, *args, expect=0):
        result = subprocess.run([sys.executable, str(GENERATOR), '--play', str(self.play), *args], capture_output=True, text=True)
        self.assertEqual(result.returncode, expect, result.stdout + result.stderr)
        return result

    def test_unchanged_inventory_keeps_identical_manifest_and_worker(self):
        self.run_generator()
        first = {p.name: p.read_bytes() for p in [self.worker, self.play / 'shell-manifest.json']}
        self.run_generator()
        self.assertEqual(first, {p.name: p.read_bytes() for p in [self.worker, self.play / 'shell-manifest.json']})
        self.run_generator('--check')
        self.assertEqual(self.worker.read_text().count('/* Shell generation:'), 1)

    def test_asset_change_invalidates_worker_without_inventory_cycle(self):
        self.run_generator()
        previous = hashlib.sha256(self.worker.read_bytes()).hexdigest()
        old_generation = json.loads((self.play / 'shell-manifest.json').read_text())['generation']
        (self.play / 'app.js').write_text('const fixture = 2;\n')
        self.run_generator('--check', expect=1)
        self.run_generator()
        manifest = json.loads((self.play / 'shell-manifest.json').read_text())
        self.assertNotEqual(manifest['generation'], old_generation)
        self.assertNotEqual(hashlib.sha256(self.worker.read_bytes()).hexdigest(), previous)
        self.assertTrue(self.worker.read_text().startswith(f"/* Shell generation: {manifest['generation']} */\n"))
        self.assertNotIn('sw.js', [item['path'] for item in manifest['assets']])
        self.run_generator('--check')

    def test_check_rejects_stale_stamp_even_with_current_manifest(self):
        self.run_generator()
        original_manifest = (self.play / 'shell-manifest.json').read_bytes()
        text = self.worker.read_text()
        self.worker.write_text(text[text.index('\n') + 1:])
        result = self.run_generator('--check', expect=1)
        self.assertIn('shell-generation stamp is stale', result.stderr)
        self.assertEqual((self.play / 'shell-manifest.json').read_bytes(), original_manifest)


if __name__ == '__main__':
    unittest.main()
