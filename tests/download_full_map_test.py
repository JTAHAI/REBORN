#!/usr/bin/env python3
"""Focused integrity and containment checks; no test accesses the network."""
from __future__ import annotations

import contextlib
import copy
import hashlib
import importlib.util
import io
import json
from pathlib import Path
import ssl
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('download_full_map', ROOT/'tools/download_full_map.py')
D = importlib.util.module_from_spec(spec)
spec.loader.exec_module(D)
BASE = 'https://example.invalid/map/'


def row(path='tiles/sample.glb', data=b'complete fixture bytes'):
    return {'path': path, 'bytes': len(data), 'sha256': hashlib.sha256(data).hexdigest()}


def inventory(items=None):
    items = [row()] if items is None else items
    return {'schema': 'north-berwick-runtime-files-v1', 'version': 'fixture-v1',
            'files': items, 'totalBytes': sum(item['bytes'] for item in items)}


class Response(io.BytesIO):
    def __init__(self, data, url, declared=None):
        super().__init__(data)
        self.url = url
        self.headers = {} if declared is None else {'Content-Length': str(declared)}

    def geturl(self):
        return self.url


class Opener:
    def __init__(self, data, response_url=None, declared=None):
        self.data, self.url, self.declared = data, response_url, declared
        self.requests = []

    def open(self, request, timeout):
        self.requests.append(request.full_url)
        return Response(self.data, self.url or request.full_url, self.declared)


class DownloaderTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)

    def tearDown(self):
        self.temp.cleanup()

    def test_current_inventory_is_valid_and_includes_the_full_geometry(self):
        actual = D.parse_index((D.MAP_ROOT/'file-index.json').read_bytes())
        self.assertGreater(len(actual['files']), 900)
        self.assertGreater(actual['totalBytes'], 1_000_000_000)
        self.assertTrue(any(item['path'].endswith('.glb') for item in actual['files']))
        self.assertTrue(all(item['bytes'] < D.FILE_LIMIT for item in actual['files']))

    def test_path_traversal_urls_backslashes_and_encodings_are_rejected(self):
        for value in ['../escape', 'a/../escape', '/absolute', '//host/path', 'a//b', './x',
                      'a\\b', 'C:/windows', 'https://other/file', '%2e%2e/escape', 'a?query', 'a#fragment', 'a\x00b']:
            with self.subTest(value=value), self.assertRaises(D.AssetError):
                D.valid_relative_path(value)

    def test_base_requires_verified_https_and_redirects_stay_in_the_package(self):
        for value in ['http://example.invalid/map/', 'https://user:pass@example.invalid/map/',
                      'https://example.invalid:444/map/', 'https://example.invalid/map/?x=1',
                      'https://example.invalid/%2e%2e/', 'file:///tmp/map/']:
            with self.subTest(value=value), self.assertRaises(D.AssetError):
                D.validate_base(value)
        for url in ['http://example.invalid/map/x', 'https://other.invalid/map/x',
                    'https://example.invalid/elsewhere/x', 'https://example.invalid/map/../x']:
            with self.subTest(value=url), self.assertRaises(D.AssetError):
                D.check_response_url(BASE, url)
        D.check_response_url(BASE, BASE+'tiles/sample.glb')
        opener = D.make_opener(BASE)
        https = next(h for h in opener.handlers if isinstance(h, D.urllib.request.HTTPSHandler))
        self.assertEqual(https._context.verify_mode, ssl.CERT_REQUIRED)
        self.assertTrue(https._context.check_hostname)

    def test_inventory_rejects_size_hash_duplicate_and_total_errors(self):
        cases = []
        bad = inventory(); bad['files'][0]['bytes'] = D.FILE_LIMIT; bad['totalBytes'] = D.FILE_LIMIT; cases.append(bad)
        bad = inventory(); bad['files'][0]['bytes'] = True; cases.append(bad)
        bad = inventory(); bad['files'][0]['sha256'] = 'not-a-sha256'; cases.append(bad)
        bad = inventory(); bad['totalBytes'] += 1; cases.append(bad)
        cases.append(inventory([row('x'), row('X')]))
        cases.append(inventory([row('file-index.json')]))
        for value in cases:
            with self.subTest(value=value), self.assertRaises(D.AssetError):
                D.parse_index(json.dumps(value).encode())
        with self.assertRaises(D.AssetError):
            D.parse_index(b'{"schema":"x","schema":"y"}')

    def test_successful_download_is_exact_atomic_and_resumable(self):
        data = b'complete fixture bytes'
        item, opener = row(data=data), Opener(data, declared=len(data))
        self.assertEqual(D.download_one(item, self.root, BASE, opener), 'downloaded')
        self.assertEqual((self.root/item['path']).read_bytes(), data)
        self.assertEqual(D.download_one(item, self.root, BASE, opener), 'cached')
        self.assertEqual(len(opener.requests), 1)
        self.assertFalse(list(self.root.rglob('.reborn-download-*')))
        self.assertTrue(D.verify_files(inventory([item]), self.root)['complete'])

    def test_bad_digest_does_not_replace_an_existing_file(self):
        item = row()
        target = self.root/item['path']; target.parent.mkdir(parents=True); target.write_bytes(b'previous bytes')
        with self.assertRaises(D.AssetError):
            D.download_one(item, self.root, BASE, Opener(b'x'*item['bytes']))
        self.assertEqual(target.read_bytes(), b'previous bytes')
        self.assertFalse(list(self.root.rglob('.reborn-download-*')))

    def test_truncated_or_oversized_responses_are_rejected(self):
        for data, declared in [(b'a', None), (b'a'*100, None), (b'complete fixture bytes', 999)]:
            with self.subTest(data=data, declared=declared), self.assertRaises(D.AssetError):
                D.download_one(row(), self.root, BASE, Opener(data, declared=declared))
        self.assertFalse((self.root/'tiles/sample.glb').exists())
        self.assertFalse(list(self.root.rglob('.reborn-download-*')))

    def test_symlink_cannot_redirect_a_download_outside_the_destination(self):
        outside = self.root/'outside'; outside.mkdir()
        destination = self.root/'destination'; destination.mkdir()
        try:
            (destination/'tiles').symlink_to(outside, target_is_directory=True)
        except (OSError, NotImplementedError):
            self.skipTest('Platform does not permit symlinks for this account.')
        with self.assertRaises(D.AssetError):
            D.download_one(row(), destination, BASE, Opener(b'complete fixture bytes'))
        self.assertFalse(list(outside.iterdir()))

    def test_remote_inventory_mismatch_stops_before_any_asset_download(self):
        path = self.root/'inventory.json'; path.write_text(json.dumps(inventory()))
        opener = Opener(b'other inventory bytes')
        with patch.object(D, 'make_opener', return_value=opener), contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
            status = D.main(['--index', str(path), '--destination', str(self.root/'output'), '--base-url', BASE])
        self.assertEqual(status, 2)
        self.assertEqual(opener.requests, [BASE+'file-index.json'])
        self.assertFalse((self.root/'output').exists())

    def test_verify_only_never_uses_network_and_reports_missing_files(self):
        path = self.root/'inventory.json'; path.write_text(json.dumps(inventory()))
        with patch.object(D, 'make_opener', side_effect=AssertionError('network not allowed')), contextlib.redirect_stdout(io.StringIO()):
            status = D.main(['--index', str(path), '--destination', str(self.root/'output'), '--verify-only'])
        self.assertEqual(status, 1)
        self.assertFalse((self.root/'output').exists())


if __name__ == '__main__':
    unittest.main(verbosity=2)
