#!/usr/bin/env python3
"""Run the canonical fail-closed 99½ REBORN aggregate qualification gate."""
from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import json
import os
import re
import signal
import shutil
import subprocess
import sys
import time
from pathlib import Path
from typing import Any

W = Path(__file__).resolve().parents[1]
DEFAULT_REGISTRY = W / 'tests/ga-gate-registry.json'
DEFAULT_REPORT = W / 'evidence/ga-gate-run.json'
DEFAULT_TRANSCRIPT = W / 'evidence/ga-gate-run.txt'
DEFAULT_CHECKPOINT = W / 'evidence/ga-gate-checkpoint.json'


def sha_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def sha_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open('rb') as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b''):
            digest.update(block)
    return digest.hexdigest()


def canonical(value: Any) -> bytes:
    return json.dumps(value, sort_keys=True, separators=(',', ':'), ensure_ascii=False).encode('utf-8')


def write_json(path: Path, value: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')


def now_iso() -> str:
    return dt.datetime.now(dt.timezone.utc).isoformat().replace('+00:00', 'Z')


def rel(path: Path) -> str:
    return path.resolve().relative_to(W).as_posix()


def resolve(value: str) -> Path:
    path = Path(value)
    return path.resolve() if path.is_absolute() else (W / path).resolve()


def command_test_file(command: list[str]) -> str | None:
    for token in command[1:]:
        if isinstance(token, str) and (token.endswith('.py') or token.endswith('.cjs')):
            return Path(token).as_posix()
    return None


def discovered_files(registry: dict) -> set[str]:
    discovered: set[str] = set()
    for pattern in registry['discovery']['patterns']:
        for path in W.glob(pattern):
            if path.is_file() and '__pycache__' not in path.parts:
                discovered.add(path.relative_to(W).as_posix())
    return discovered


def validate_registry(registry: dict) -> dict:
    config = json.loads((W / 'release-config.json').read_text(encoding='utf-8'))
    if registry.get('schema') != 'reborn-ga-gate-registry-v1':
        raise ValueError('Unsupported GA gate registry schema')
    for key in ('runtime', 'pass', 'build'):
        if registry.get(key) != config.get(key):
            raise ValueError(f'Registry {key} does not match release-config.json')
    if registry.get('workOrder') != 'J01':
        raise ValueError('Registry must be owned by J01')
    policy = registry.get('policy') or {}
    required_truths = ['failClosed', 'freshEvidenceRequired', 'requiredSuiteFailureIsFatal', 'blockedIsNotPassed']
    if not all(policy.get(key) is True for key in required_truths):
        raise ValueError('Registry policy is not fail-closed')
    if policy.get('unregisteredExecutableTestsAllowed') is not False or policy.get('inheritedEvidenceMayCountAsFresh') is not False:
        raise ValueError('Registry permits unregistered or inherited evidence')

    suites = registry.get('suites')
    if not isinstance(suites, list) or not suites:
        raise ValueError('Registry has no suites')
    ids: set[str] = set(); commands: set[str] = set(); transcripts: set[str] = set(); evidence_paths: set[str] = set(); registered: set[str] = set()
    total_passed = total_failed = total_blocked = 0
    for index, suite in enumerate(suites):
        sid = str(suite.get('id') or '')
        if not re.fullmatch(r'[a-z0-9][a-z0-9-]*', sid):
            raise ValueError(f'Invalid suite id at index {index}')
        if sid in ids:
            raise ValueError(f'Duplicate suite id: {sid}')
        ids.add(sid)
        command = suite.get('command')
        if not isinstance(command, list) or len(command) < 2 or not all(isinstance(item, str) and item for item in command):
            raise ValueError(f'Invalid command for {sid}')
        signature = json.dumps(command, separators=(',', ':'))
        if signature in commands:
            raise ValueError(f'Duplicate suite command: {sid}')
        commands.add(signature)
        test_file = command_test_file(command)
        if not test_file or not resolve(test_file).is_file():
            raise ValueError(f'Suite {sid} does not point to an existing executable test file')
        registered.add(test_file)
        transcript = str(suite.get('transcript') or '')
        if not transcript.startswith('evidence/') or transcript in transcripts:
            raise ValueError(f'Duplicate or invalid transcript path for {sid}: {transcript}')
        transcripts.add(transcript)
        for item in suite.get('machineEvidence', []):
            item = str(item)
            if not item.startswith('evidence/') or item in evidence_paths or item in transcripts:
                raise ValueError(f'Duplicate or invalid machine-evidence path for {sid}: {item}')
            evidence_paths.add(item)
        summary_path = suite.get('summaryEvidence')
        if summary_path and summary_path not in suite.get('machineEvidence', []):
            raise ValueError(f'Summary evidence for {sid} is not declared as machine evidence')
        env_path = suite.get('envEvidence')
        if env_path and env_path not in suite.get('machineEvidence', []):
            raise ValueError(f'Environment evidence for {sid} is not declared as machine evidence')
        for key in ('expectedPassed', 'expectedFailed', 'expectedBlocked'):
            if not isinstance(suite.get(key), int) or suite[key] < 0:
                raise ValueError(f'Invalid {key} for {sid}')
        if suite['expectedPassed'] <= 0 or suite['expectedFailed'] != 0:
            raise ValueError(f'Suite {sid} has an invalid required success contract')
        if not isinstance(suite.get('timeoutSeconds'), int) or suite['timeoutSeconds'] < 1:
            raise ValueError(f'Invalid timeout for {sid}')
        total_passed += suite['expectedPassed']; total_failed += suite['expectedFailed']; total_blocked += suite['expectedBlocked']

    exclusions = registry.get('discovery', {}).get('exclusions', [])
    excluded: set[str] = set()
    for item in exclusions:
        path = str(item.get('path') or '')
        reason = str(item.get('reason') or '').strip()
        if not path or not reason:
            raise ValueError('Every discovered-file exclusion requires a path and reason')
        if path in excluded:
            raise ValueError(f'Duplicate discovery exclusion: {path}')
        if not resolve(path).is_file():
            raise ValueError(f'Excluded helper does not exist: {path}')
        excluded.add(path)

    discovered = discovered_files(registry)
    unknown = sorted(discovered - registered - excluded)
    missing = sorted(registered - discovered)
    overlap = sorted(registered & excluded)
    if unknown:
        raise ValueError('Unregistered executable test files: ' + ', '.join(unknown))
    if missing:
        raise ValueError('Registered test files were not discovered: ' + ', '.join(missing))
    if overlap:
        raise ValueError('Test files cannot be both registered and excluded: ' + ', '.join(overlap))
    totals = registry.get('expectedTotals') or {}
    expected = {'passed': total_passed, 'failed': total_failed, 'blocked': total_blocked, 'suites': len(suites)}
    if totals != expected:
        raise ValueError(f'Registry expectedTotals mismatch: declared {totals}, calculated {expected}')
    return {'suites': len(suites), 'registered': sorted(registered), 'excluded': sorted(excluded), 'discovered': sorted(discovered), 'totals': expected}


def summary_from_json(path: Path) -> dict:
    data = json.loads(path.read_text(encoding='utf-8'))
    summary = data.get('summary', data)
    if not isinstance(summary, dict):
        raise ValueError(f'Machine evidence has no summary object: {rel(path)}')
    return {
        'passed': int(summary.get('passed', 0)),
        'failed': int(summary.get('failed', 0)),
        'blocked': int(summary.get('blocked', 0)),
    }


def summary_from_text(text: str) -> dict:
    matches = list(re.finditer(r'\bSUMMARY\s+(\d+)\s*/\s*(\d+)\b', text, flags=re.I))
    if not matches:
        raise ValueError('Suite transcript contains no SUMMARY passed/total marker and no summaryEvidence was declared')
    passed, total = map(int, matches[-1].groups())
    return {'passed': passed, 'failed': max(0, total - passed), 'blocked': 0}


def remove_path(path: Path) -> None:
    if path.is_dir():
        shutil.rmtree(path)
    elif path.exists():
        path.unlink()


def expand_command(command: list[str]) -> list[str]:
    node = shutil.which('node') or 'node'
    return [sys.executable if token == '{python}' else node if token == '{node}' else token for token in command]


def run_suite(suite: dict) -> dict:
    transcript = resolve(suite['transcript'])
    machine = [resolve(item) for item in suite.get('machineEvidence', [])]
    for item in [transcript, *machine, *(resolve(item) for item in suite.get('clearPaths', []))]:
        remove_path(item)
    transcript.parent.mkdir(parents=True, exist_ok=True)
    env = {**os.environ, 'PYTHONHASHSEED': '0'}
    if suite.get('envEvidence'):
        env['REBORN_TEST_OUTPUT'] = str(resolve(suite['envEvidence']))
    command = expand_command(suite['command'])
    started = now_iso(); start_ns = time.monotonic_ns()
    timeout = False
    popen_kwargs = {
        'cwd': W,
        'stdout': None,
        'stderr': subprocess.STDOUT,
        'env': env,
        'text': True,
    }
    if os.name == 'nt':
        popen_kwargs['creationflags'] = getattr(subprocess, 'CREATE_NEW_PROCESS_GROUP', 0)
    else:
        popen_kwargs['start_new_session'] = True
    with transcript.open('w', encoding='utf-8', newline='') as stream:
        popen_kwargs['stdout'] = stream
        process = subprocess.Popen(command, **popen_kwargs)
        try:
            exit_code = process.wait(timeout=suite['timeoutSeconds'])
        except subprocess.TimeoutExpired:
            timeout = True
            exit_code = 124
            if os.name == 'nt':
                subprocess.run(['taskkill', '/PID', str(process.pid), '/T', '/F'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=False)
            else:
                try:
                    os.killpg(process.pid, signal.SIGKILL)
                except ProcessLookupError:
                    pass
            try:
                process.wait(timeout=10)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait()
            stream.write('\nTIMEOUT\n')
        finally:
            # Playwright/Chromium descendants can outlive a successful test briefly and
            # keep inherited stdout pipes open. Every suite has its own process group;
            # clean any leftovers after the main test process has exited.
            if os.name == 'nt':
                subprocess.run(['taskkill', '/PID', str(process.pid), '/T', '/F'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=False)
            else:
                try:
                    os.killpg(process.pid, signal.SIGTERM)
                except ProcessLookupError:
                    pass
    duration_ms = round((time.monotonic_ns() - start_ns) / 1_000_000, 3)
    output = transcript.read_text(encoding='utf-8')
    evidence_records = []
    for path in machine:
        if path.is_file():
            evidence_records.append({'path': rel(path), 'bytes': path.stat().st_size, 'sha256': sha_file(path)})
    observed = None; parse_error = None
    try:
        if suite.get('summaryEvidence'):
            summary_path = resolve(suite['summaryEvidence'])
            if not summary_path.is_file():
                raise ValueError(f'Missing fresh machine evidence: {suite["summaryEvidence"]}')
            observed = summary_from_json(summary_path)
        else:
            observed = summary_from_text(output)
    except Exception as error:
        parse_error = str(error)
    expected = {'passed': suite['expectedPassed'], 'failed': suite['expectedFailed'], 'blocked': suite['expectedBlocked']}
    missing_evidence = [rel(path) for path in machine if not path.is_file()]
    passed = exit_code == 0 and not timeout and not missing_evidence and parse_error is None and observed == expected
    return {
        'name': suite['id'], 'category': suite['category'], 'status': 'passed' if passed else 'failed',
        'command': command, 'commandDisplay': ' '.join(command), 'startedAt': started, 'completedAt': now_iso(),
        'durationMs': duration_ms, 'timeout': timeout, 'exitCode': exit_code,
        'expected': expected, 'observed': observed, 'parseError': parse_error, 'missingEvidence': missing_evidence,
        'transcript': {'path': rel(transcript), 'bytes': transcript.stat().st_size, 'sha256': sha_file(transcript)},
        'machineEvidence': evidence_records,
        'execution': 'fresh',
    }


def build_test_summary(registry: dict, suite_records: list[dict]) -> dict:
    passed = sum(record['observed']['passed'] for record in suite_records if record['status'] == 'passed')
    failed = sum((record['observed'] or {}).get('failed', 0) for record in suite_records)
    blocked = sum((record['observed'] or {}).get('blocked', 0) for record in suite_records)
    all_passed = all(record['status'] == 'passed' for record in suite_records)
    return {
        'schema': 'reborn-test-summary-v14',
        'runtime': registry['runtime'], 'pass': registry['pass'], 'build': registry['build'],
        'totals': {'passed': passed, 'failed': failed if all_passed else max(1, failed), 'blocked': blocked},
        'suites': [{'name': record['name'], 'passed': (record['observed'] or {}).get('passed', 0), 'failed': (record['observed'] or {}).get('failed', 0), 'blocked': (record['observed'] or {}).get('blocked', 0), 'status': record['status']} for record in suite_records],
        'commands': [{'name': record['name'], 'command': record['command'], 'exitCode': record['exitCode'], 'output': record['transcript']['path'], 'outputSha256': record['transcript']['sha256'], 'machineEvidence': record['machineEvidence'], 'execution': record['execution']} for record in suite_records],
        'blocked': [{'gate':'direct-local-http-navigation','status':'blocked','reason':'Chromium test environment returned ERR_BLOCKED_BY_ADMINISTRATOR; exact packaged-file execution passed separately.'}] if blocked else [],
        'limits': [
            'No owner visual or driving-feel approval is inferred.',
            'No physical controller, touch, speaker/headphone, assistive-technology, GPU, thermal, battery, cross-tab activation or soak certification is claimed.',
            'Canvas compatibility image evidence and SwiftShader WebGL recovery evidence are not physical-GPU performance benchmarks.',
            'J01 aggregate-gate completeness is engineering evidence; J02 still requires owner approval of the exact support matrix and hardware floors.',
            'J03 qualification recording is available but contains no manufactured physical-device result.',
            'Fresh-save and upgraded-save completion proofs are deterministic engineering evidence, not owner or physical-device acceptance.',
            'The canonical hosting contract defines intended static-host behavior but does not claim production deployment.'
        ],
    }



def tree_fingerprint() -> str:
    digest = hashlib.sha256()
    roots = [W / 'release-config.json', W / 'src', W / 'tests', W / 'tools']
    files: list[Path] = []
    for root in roots:
        if root.is_file():
            files.append(root)
        elif root.is_dir():
            files.extend(path for path in root.rglob('*') if path.is_file() and '__pycache__' not in path.parts and not path.name.endswith(('.pyc','.pyo')))
    generated = {
        'src/website/release-source.json',
        'src/website/play/release-source.json',
    }
    for path in sorted(files, key=lambda item: item.relative_to(W).as_posix()):
        relative_text = path.relative_to(W).as_posix()
        if relative_text in generated or relative_text.startswith('src/website/downloads/'):
            continue
        relative = relative_text.encode('utf-8')
        digest.update(len(relative).to_bytes(4, 'big')); digest.update(relative)
        content = path.read_bytes(); digest.update(len(content).to_bytes(8, 'big')); digest.update(content)
    return digest.hexdigest()


def verify_record_files(record: dict) -> None:
    transcript = resolve(record['transcript']['path'])
    if not transcript.is_file() or sha_file(transcript) != record['transcript']['sha256']:
        raise ValueError(f'Checkpoint transcript changed: {record["name"]}')
    for item in record.get('machineEvidence', []):
        path = resolve(item['path'])
        if not path.is_file() or sha_file(path) != item['sha256']:
            raise ValueError(f'Checkpoint machine evidence changed: {record["name"]}:{item["path"]}')


def write_checkpoint(path: Path, registry_path: Path, registry: dict, records: list[dict], started_at: str, fingerprint: str) -> None:
    write_json(path, {
        'schema':'reborn-ga-gate-checkpoint-v1', 'runtime':registry['runtime'], 'pass':registry['pass'], 'build':registry['build'],
        'registrySha256':sha_file(registry_path), 'candidateFingerprint':fingerprint, 'startedAt':started_at,
        'completedSuites':[record['name'] for record in records], 'records':records,
    })

def run_fresh(registry_path: Path, report_path: Path, transcript_path: Path, checkpoint_path: Path, resume: bool = False) -> int:
    registry = json.loads(registry_path.read_text(encoding='utf-8'))
    validation = validate_registry(registry)
    lines = [f'99½ REBORN aggregate GA gate · {registry["runtime"]}', f'Registry: {rel(registry_path)}', f'Suites: {validation["suites"]}', '']
    fingerprint = tree_fingerprint()
    records: list[dict] = []
    started_at = now_iso()
    if resume:
        if not checkpoint_path.is_file():
            raise ValueError('No aggregate-gate checkpoint exists to resume')
        checkpoint = json.loads(checkpoint_path.read_text(encoding='utf-8'))
        if checkpoint.get('schema') != 'reborn-ga-gate-checkpoint-v1':
            raise ValueError('Unsupported aggregate-gate checkpoint schema')
        if any(checkpoint.get(key) != registry.get(key) for key in ('runtime','pass','build')):
            raise ValueError('Aggregate-gate checkpoint belongs to another candidate')
        if checkpoint.get('registrySha256') != sha_file(registry_path):
            raise ValueError('Aggregate-gate checkpoint registry hash differs')
        if checkpoint.get('candidateFingerprint') != fingerprint:
            raise ValueError('Candidate source changed after the aggregate gate started; restart fresh')
        records = list(checkpoint.get('records') or [])
        expected_prefix = [suite['id'] for suite in registry['suites'][:len(records)]]
        if [record.get('name') for record in records] != expected_prefix or not all(record.get('status') == 'passed' for record in records):
            raise ValueError('Aggregate-gate checkpoint is not a passed registry prefix')
        for record in records:
            verify_record_files(record)
        started_at = checkpoint.get('startedAt') or started_at
        print(f'Resuming after {len(records)} verified fresh suites.', flush=True)
    else:
        remove_path(checkpoint_path)
    for record in records:
        lines.append(f'{record["status"].upper():6s} {record["name"]} · {record["durationMs"]:.1f} ms · {record["observed"] or record["parseError"]}')
    for index, suite in enumerate(registry['suites'][len(records):], start=len(records)+1):
        print(f'[{index:02d}/{len(registry["suites"]):02d}] {suite["id"]}', flush=True)
        record = run_suite(suite); records.append(record)
        lines.append(f'{record["status"].upper():6s} {record["name"]} · {record["durationMs"]:.1f} ms · {record["observed"] or record["parseError"]}')
        write_checkpoint(checkpoint_path, registry_path, registry, records, started_at, fingerprint)
        if record['status'] != 'passed':
            break
    summary = build_test_summary(registry, records)
    success = all(record['status'] == 'passed' for record in records) and summary['totals'] == {key: registry['expectedTotals'][key] for key in ('passed','failed','blocked')}
    report = {
        'schema':'reborn-ga-gate-run-v1','runtime':registry['runtime'],'pass':registry['pass'],'build':registry['build'],'workOrder':'J01',
        'startedAt':started_at,'completedAt':now_iso(),'status':'passed' if success else 'failed',
        'candidateFingerprint':fingerprint,
        'registry':{'path':rel(registry_path),'sha256':sha_file(registry_path),'canonicalSha256':sha_bytes(canonical(registry))},
        'discovery':validation,'policy':registry['policy'],'suites':records,'testSummary':summary,
        'claims':{'J01EngineeringComplete':success,'J02OwnerApproved':False,'J03PhysicalEvidenceComplete':False,'ownerApproval':False,'physicalDeviceCertification':False,'rc':False,'ga':False}
    }
    write_json(report_path, report)
    lines += ['', f'TOTAL {summary["totals"]}', f'GATE {report["status"].upper()}', f'Report SHA-256 {sha_file(report_path)}']
    transcript_path.parent.mkdir(parents=True, exist_ok=True); transcript_path.write_text('\n'.join(lines)+'\n', encoding='utf-8')
    print(json.dumps({'status':report['status'],'totals':summary['totals'],'suites':len(records),'report':rel(report_path)}, indent=2))
    if success: remove_path(checkpoint_path)
    return 0 if success else 1


def verify_reuse(registry_path: Path, report_path: Path) -> int:
    registry = json.loads(registry_path.read_text(encoding='utf-8')); validation = validate_registry(registry)
    report = json.loads(report_path.read_text(encoding='utf-8'))
    if report.get('schema') != 'reborn-ga-gate-run-v1' or report.get('status') != 'passed':
        raise ValueError('Reusable aggregate-gate report is missing or not passed')
    if report.get('runtime') != registry['runtime'] or report.get('pass') != registry['pass'] or report.get('build') != registry['build']:
        raise ValueError('Reusable aggregate-gate report belongs to another candidate')
    if report.get('registry', {}).get('sha256') != sha_file(registry_path):
        raise ValueError('Reusable aggregate-gate report registry hash differs')
    if report.get('candidateFingerprint') != tree_fingerprint():
        raise ValueError('Reusable aggregate-gate report candidate fingerprint differs; run the gate fresh')
    if len(report.get('suites', [])) != validation['suites']:
        raise ValueError('Reusable aggregate-gate report has the wrong suite count')
    for record in report['suites']:
        transcript = resolve(record['transcript']['path'])
        if not transcript.is_file() or sha_file(transcript) != record['transcript']['sha256']:
            raise ValueError(f'Reusable transcript changed: {record["name"]}')
        for item in record.get('machineEvidence', []):
            path = resolve(item['path'])
            if not path.is_file() or sha_file(path) != item['sha256']:
                raise ValueError(f'Reusable machine evidence changed: {record["name"]}:{item["path"]}')
    expected = {key:registry['expectedTotals'][key] for key in ('passed','failed','blocked')}
    if report['testSummary']['totals'] != expected:
        raise ValueError('Reusable aggregate-gate totals differ from the registry')
    print(json.dumps({'status':'passed-reuse-verified','totals':expected,'suites':validation['suites'],'report':rel(report_path)}, indent=2))
    return 0


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument('--registry', type=Path, default=DEFAULT_REGISTRY)
    parser.add_argument('--report', type=Path, default=DEFAULT_REPORT)
    parser.add_argument('--transcript', type=Path, default=DEFAULT_TRANSCRIPT)
    parser.add_argument('--validate-only', action='store_true')
    parser.add_argument('--reuse', action='store_true')
    parser.add_argument('--resume', action='store_true')
    parser.add_argument('--checkpoint', type=Path, default=DEFAULT_CHECKPOINT)
    args = parser.parse_args()
    registry_path = args.registry.resolve(); report_path = args.report.resolve(); transcript_path = args.transcript.resolve(); checkpoint_path = args.checkpoint.resolve()
    try:
        registry = json.loads(registry_path.read_text(encoding='utf-8'))
        validation = validate_registry(registry)
        if args.validate_only:
            print(json.dumps({'valid':True,'registry':str(registry_path),'runtime':registry['runtime'],'validation':validation}, indent=2))
            return 0
        if args.reuse:
            return verify_reuse(registry_path, report_path)
        return run_fresh(registry_path, report_path, transcript_path, checkpoint_path, resume=args.resume)
    except Exception as error:
        print(f'GA GATE ERROR: {error}', file=sys.stderr)
        return 2


if __name__ == '__main__':
    raise SystemExit(main())
