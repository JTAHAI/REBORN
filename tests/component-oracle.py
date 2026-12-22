from __future__ import annotations

import json
import subprocess
import tempfile
from pathlib import Path

WORKSPACE = Path(__file__).resolve().parents[1]
TOOL = WORKSPACE / 'tools/glb_component_oracle.py'
GLB = WORKSPACE / 'src/website/play/assets/vehicles/jetta-mkiv/volkswagen-bora-jetta-mk4-2005.cc-by-4.0.glb'
ORACLE = WORKSPACE / 'src/website/play/assets/vehicles/jetta-mkiv/component-oracle.json'
EVIDENCE = WORKSPACE / 'evidence'
REPORT = EVIDENCE / 'component-oracle.json'


def run(oracle: Path) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        ['python3', str(TOOL), '--glb', str(GLB), '--oracle', str(oracle)],
        text=True,
        capture_output=True,
        check=False,
    )


expected = json.loads(ORACLE.read_text(encoding='utf-8'))
checks: list[dict[str, object]] = []

positive = run(ORACLE)
checks.append({'id': 'independent-parser-matches-checked-in-oracle', 'passed': positive.returncode == 0, 'stdout': positive.stdout.strip(), 'stderr': positive.stderr.strip()})

checks.extend([
    {'id': 'component-count', 'passed': expected['totals']['componentCount'] == 30, 'actual': expected['totals']['componentCount']},
    {'id': 'source-primitive-count', 'passed': expected['totals']['sourcePrimitiveCount'] == 107, 'actual': expected['totals']['sourcePrimitiveCount']},
    {'id': 'vertex-count', 'passed': expected['totals']['vertexCount'] == 120933, 'actual': expected['totals']['vertexCount']},
    {'id': 'triangle-count', 'passed': expected['totals']['triangleCount'] == 147954, 'actual': expected['totals']['triangleCount']},
    {'id': 'glb-hash', 'passed': expected['source']['sha256'] == 'ac9f1d907807e5cdb0cb02beeb676f2f4ebe6c53f363d5fec3cbe183604d2e3f', 'actual': expected['source']['sha256']},
    {'id': 'explicit-bora-badge-exclusion', 'passed': expected['contract']['excluded'] == [{'component': 'BoraVR6_trunk', 'nodeIndex': 158, 'meshIndex': 96, 'reason': 'Bora trunk badge omitted for Jetta identity'}], 'actual': expected['contract']['excluded']},
    {'id': 'expected-runtime-material-batches', 'passed': expected['contract']['expectedMaterialBatchesAfterRuntimeMerge'] == 6, 'actual': expected['contract']['expectedMaterialBatchesAfterRuntimeMerge']},
])

# The expected file cannot be silently regenerated during verification. A single
# changed expected count must fail against the unchanged GLB.
with tempfile.TemporaryDirectory(prefix='reborn-oracle-negative-') as temporary:
    mutated = json.loads(json.dumps(expected))
    mutated['components'][0]['primitiveCount'] += 1
    mutated_path = Path(temporary) / 'mutated-oracle.json'
    mutated_path.write_text(json.dumps(mutated), encoding='utf-8')
    negative = run(mutated_path)
    checks.append({
        'id': 'mutated-expected-manifest-fails-closed',
        'passed': negative.returncode != 0 and 'component oracle mismatch' in (negative.stderr + negative.stdout),
        'returnCode': negative.returncode,
        'message': (negative.stderr + negative.stdout).strip(),
    })

# A missing critical body component is independently visible as a contract failure.
critical = set(expected['contract']['criticalComponents'])
component_ids = {component['id'] for component in expected['components']}
checks.append({'id': 'all-critical-components-present', 'passed': critical <= component_ids, 'missing': sorted(critical - component_ids)})

passed = sum(1 for item in checks if item['passed'])
failed = len(checks) - passed
report = {
    'schema': 'reborn-component-oracle-test-v1',
    'runtime': '0.64.0-world-atmosphere-p067',
    'toolBoundary': 'Python parser reads the GLB directly and does not import or execute the browser runtime.',
    'checks': checks,
    'summary': {'passed': passed, 'failed': failed},
}
EVIDENCE.mkdir(parents=True, exist_ok=True)
REPORT.write_text(json.dumps(report, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
print(json.dumps(report['summary'], indent=2))
if failed:
    raise SystemExit(1)
