#!/usr/bin/env python3
"""Independent GLB parser for the 99½ REBORN Buttercup component oracle.

This tool never imports or executes the browser runtime. It resolves the source GLB
node hierarchy, selects an explicit set of reviewed MkIV components, and calculates
stable primitive fingerprints, counts and game-axis bounds for comparison with the
checked-in oracle manifest.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import struct
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Iterable

CANONICAL_COMPONENTS = (
    'BoraVR6_body',
    'BoraVR6_bumper_F',
    'BoraVR6_bumper_R',
    'BoraVR6_door_RL',
    'BoraVR6_door_RR',
    'BoraVR6_door_FL',
    'BoraVR6_door_FR',
    'BoraVR6_roof_plain',
    'BoraVR6_trunk',
    'BoraVR6_windshield',
    'BoraVR6_hood',
    'BoraVR6_doorglass_FL',
    'BoraVR6_doorglass_FR',
    'BoraVR6_doorglass_RL',
    'BoraVR6_doorglass_RR',
    'BoraVR6_headlightframe_L',
    'BoraVR6_headlightframe_R',
    'BoraVR6_taillightframe_L',
    'BoraVR6_taillightframe_R',
    'BoraVR6_taillightglass_L',
    'BoraVR6_taillightglass_R',
    'BoraVR6_mirror_L',
    'BoraVR6_mirror_R',
    'BoraVR6_fender_L',
    'BoraVR6_fender_R',
    'BoraVR6_dno',
    'BoraVR6_interior',
    'BoraVR6_backlight',
    'BoraVR6_headlightglass_L',
    'BoraVR6_headlightglass_R',
)
COMPONENT_SET = frozenset(CANONICAL_COMPONENTS)
CRITICAL_COMPONENTS = frozenset({
    'BoraVR6_body', 'BoraVR6_bumper_F', 'BoraVR6_bumper_R',
    'BoraVR6_door_FL', 'BoraVR6_door_FR', 'BoraVR6_door_RL', 'BoraVR6_door_RR',
    'BoraVR6_roof_plain', 'BoraVR6_trunk', 'BoraVR6_hood',
    'BoraVR6_fender_L', 'BoraVR6_fender_R', 'BoraVR6_windshield', 'BoraVR6_backlight',
})
SYMMETRY_PAIRS = (
    ('BoraVR6_door_FL', 'BoraVR6_door_FR'),
    ('BoraVR6_door_RL', 'BoraVR6_door_RR'),
    ('BoraVR6_doorglass_FL', 'BoraVR6_doorglass_FR'),
    ('BoraVR6_doorglass_RL', 'BoraVR6_doorglass_RR'),
    ('BoraVR6_headlightframe_L', 'BoraVR6_headlightframe_R'),
    ('BoraVR6_headlightglass_L', 'BoraVR6_headlightglass_R'),
    ('BoraVR6_taillightframe_L', 'BoraVR6_taillightframe_R'),
    ('BoraVR6_taillightglass_L', 'BoraVR6_taillightglass_R'),
    ('BoraVR6_mirror_L', 'BoraVR6_mirror_R'),
    ('BoraVR6_fender_L', 'BoraVR6_fender_R'),
)
COMPONENT_TYPE_WIDTH = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
COMPONENT_FORMAT = {
    5120: ('b', 1), 5121: ('B', 1), 5122: ('h', 2), 5123: ('H', 2),
    5125: ('I', 4), 5126: ('f', 4),
}


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


@dataclass(frozen=True)
class Glb:
    path: Path
    data: bytes
    document: dict[str, Any]
    binary: bytes


def load_glb(path: Path) -> Glb:
    data = path.read_bytes()
    if len(data) < 20:
        raise ValueError('GLB is truncated')
    magic, version, declared_length = struct.unpack_from('<III', data, 0)
    if magic != 0x46546C67:
        raise ValueError('invalid GLB magic')
    if version != 2:
        raise ValueError(f'unsupported GLB version {version}')
    if declared_length != len(data):
        raise ValueError(f'GLB declared length {declared_length} != file length {len(data)}')
    at = 12
    document: dict[str, Any] | None = None
    binary: bytes | None = None
    while at < len(data):
        length, chunk_type = struct.unpack_from('<II', data, at)
        payload = data[at + 8:at + 8 + length]
        if len(payload) != length:
            raise ValueError('truncated GLB chunk')
        if chunk_type == 0x4E4F534A:
            document = json.loads(payload.rstrip(b'\x00 \t\r\n').decode('utf-8'))
        elif chunk_type == 0x004E4942:
            binary = payload
        at += 8 + length
    if document is None or binary is None:
        raise ValueError('GLB must contain JSON and BIN chunks')
    return Glb(path=path, data=data, document=document, binary=binary)


def accessor_values(glb: Glb, accessor_index: int) -> tuple[list[tuple[float, ...]], bytes, dict[str, Any]]:
    doc = glb.document
    accessor = doc['accessors'][accessor_index]
    if 'bufferView' not in accessor:
        raise ValueError(f'sparse/unbacked accessor {accessor_index} is unsupported by the game contract')
    view = doc['bufferViews'][accessor['bufferView']]
    if view.get('buffer', 0) != 0:
        raise ValueError('only the embedded GLB buffer is supported')
    width = COMPONENT_TYPE_WIDTH[accessor['type']]
    fmt, size = COMPONENT_FORMAT[accessor['componentType']]
    stride = view.get('byteStride', width * size)
    base = view.get('byteOffset', 0) + accessor.get('byteOffset', 0)
    count = accessor['count']
    values: list[tuple[float, ...]] = []
    raw = bytearray()
    for row in range(count):
        offset = base + row * stride
        packed = glb.binary[offset:offset + width * size]
        if len(packed) != width * size:
            raise ValueError(f'accessor {accessor_index} exceeds BIN chunk')
        raw.extend(packed)
        values.append(tuple(struct.unpack('<' + fmt * width, packed)))
    return values, bytes(raw), accessor


def game_position(value: Iterable[float]) -> tuple[float, float, float]:
    x, y, z = value
    # Browser runtime mapping: source X lateral, Y longitudinal, Z vertical.
    return (float(x), float(z) - 0.134, float(y))


def rounded(values: Iterable[float]) -> list[float]:
    return [round(float(value), 6) for value in values]


def canonical_component(nodes: list[dict[str, Any]], parent: dict[int, int], node_index: int) -> tuple[str | None, list[str]]:
    lineage: list[str] = []
    current: int | None = node_index
    while current is not None:
        name = nodes[current].get('name', '')
        lineage.append(name)
        current = parent.get(current)
    component = next((name for name in lineage if name in COMPONENT_SET), None)
    return component, lineage


def primitive_record(glb: Glb, node_index: int, mesh_index: int, primitive_index: int, component: str, lineage: list[str]) -> dict[str, Any]:
    doc = glb.document
    primitive = doc['meshes'][mesh_index]['primitives'][primitive_index]
    if 'POSITION' not in primitive.get('attributes', {}):
        raise ValueError(f'node {node_index} primitive {primitive_index} lacks POSITION')
    positions, position_raw, position_accessor = accessor_values(glb, primitive['attributes']['POSITION'])
    if 'NORMAL' in primitive['attributes']:
        _, normal_raw, _ = accessor_values(glb, primitive['attributes']['NORMAL'])
    else:
        normal_raw = b''
    if 'indices' in primitive:
        indices, index_raw, index_accessor = accessor_values(glb, primitive['indices'])
        flat_indices = [int(row[0]) for row in indices]
    else:
        flat_indices = list(range(len(positions)))
        index_raw = b''.join(struct.pack('<I', value) for value in flat_indices)
        index_accessor = {'componentType': 5125, 'count': len(flat_indices), 'type': 'SCALAR'}
    if len(flat_indices) % 3:
        raise ValueError(f'node {node_index} primitive {primitive_index} index count is not divisible by 3')
    mapped = [game_position(value) for value in positions]
    minimum = [min(value[axis] for value in mapped) for axis in range(3)]
    maximum = [max(value[axis] for value in mapped) for axis in range(3)]
    material_index = primitive.get('material')
    material_name = None
    if material_index is not None:
        material_name = doc.get('materials', [])[material_index].get('name', f'material-{material_index}')
    fingerprint = hashlib.sha256()
    fingerprint.update(component.encode('utf-8'))
    fingerprint.update(struct.pack('<III', node_index, mesh_index, primitive_index))
    fingerprint.update(position_raw)
    fingerprint.update(normal_raw)
    fingerprint.update(index_raw)
    return {
        'nodeIndex': node_index,
        'nodeName': doc['nodes'][node_index].get('name', ''),
        'meshIndex': mesh_index,
        'meshName': doc['meshes'][mesh_index].get('name', ''),
        'primitiveIndex': primitive_index,
        'materialIndex': material_index,
        'materialName': material_name,
        'positionAccessor': primitive['attributes']['POSITION'],
        'normalAccessor': primitive['attributes'].get('NORMAL'),
        'indexAccessor': primitive.get('indices'),
        'vertexCount': position_accessor['count'],
        'indexCount': len(flat_indices),
        'triangleCount': len(flat_indices) // 3,
        'gameBounds': {'min': rounded(minimum), 'max': rounded(maximum)},
        'geometrySha256': fingerprint.hexdigest(),
        'lineage': lineage,
    }


def build_oracle(path: Path) -> dict[str, Any]:
    glb = load_glb(path)
    doc = glb.document
    nodes = doc['nodes']
    parent: dict[int, int] = {}
    for index, node in enumerate(nodes):
        for child in node.get('children', []):
            if child in parent:
                raise ValueError(f'node {child} has multiple parents')
            parent[child] = index

    components: dict[str, list[dict[str, Any]]] = {name: [] for name in CANONICAL_COMPONENTS}
    excluded: list[dict[str, Any]] = []
    for node_index, node in enumerate(nodes):
        if 'mesh' not in node:
            continue
        component, lineage = canonical_component(nodes, parent, node_index)
        if component is None:
            continue
        mesh_index = node['mesh']
        # The source asset's small Bora trunk badge is intentionally excluded.
        if component == 'BoraVR6_trunk' and mesh_index == 96:
            excluded.append({'component': component, 'nodeIndex': node_index, 'meshIndex': mesh_index, 'reason': 'Bora trunk badge omitted for Jetta identity'})
            continue
        for primitive_index, primitive in enumerate(doc['meshes'][mesh_index]['primitives']):
            if 'POSITION' not in primitive.get('attributes', {}):
                continue
            components[component].append(primitive_record(glb, node_index, mesh_index, primitive_index, component, lineage))

    missing = [name for name, primitives in components.items() if not primitives]
    if missing:
        raise ValueError(f'required canonical components have no primitives: {missing}')

    component_entries: list[dict[str, Any]] = []
    total_triangles = 0
    total_vertices = 0
    total_primitives = 0
    overall_min = [math.inf, math.inf, math.inf]
    overall_max = [-math.inf, -math.inf, -math.inf]
    for component in CANONICAL_COMPONENTS:
        primitives = sorted(components[component], key=lambda item: (item['nodeIndex'], item['primitiveIndex']))
        bounds_min = [min(item['gameBounds']['min'][axis] for item in primitives) for axis in range(3)]
        bounds_max = [max(item['gameBounds']['max'][axis] for item in primitives) for axis in range(3)]
        for axis in range(3):
            overall_min[axis] = min(overall_min[axis], bounds_min[axis])
            overall_max[axis] = max(overall_max[axis], bounds_max[axis])
        triangles = sum(item['triangleCount'] for item in primitives)
        vertices = sum(item['vertexCount'] for item in primitives)
        total_triangles += triangles
        total_vertices += vertices
        total_primitives += len(primitives)
        component_hash = sha256_bytes(json.dumps(primitives, sort_keys=True, separators=(',', ':'), ensure_ascii=False).encode('utf-8'))
        component_entries.append({
            'id': component,
            'critical': component in CRITICAL_COMPONENTS,
            'primitiveCount': len(primitives),
            'vertexCount': vertices,
            'triangleCount': triangles,
            'gameBounds': {'min': rounded(bounds_min), 'max': rounded(bounds_max)},
            'componentSha256': component_hash,
            'primitives': primitives,
        })

    return {
        'schema': 'reborn-mkiv-component-oracle-v1',
        'project': '99½ REBORN',
        'purpose': 'Independent expected manifest for the reviewed MkIV source components; this proves structural presence, not owner visual approval.',
        'source': {
            'path': 'assets/vehicles/jetta-mkiv/volkswagen-bora-jetta-mk4-2005.cc-by-4.0.glb',
            'bytes': len(glb.data),
            'sha256': sha256_bytes(glb.data),
            'glbVersion': 2,
        },
        'contract': {
            'axisMap': 'source (X lateral, Y longitudinal, Z vertical) -> game (X, Z-0.134, Y)',
            'componentOrder': list(CANONICAL_COMPONENTS),
            'criticalComponents': sorted(CRITICAL_COMPONENTS),
            'symmetryPairs': [list(pair) for pair in SYMMETRY_PAIRS],
            'excluded': excluded,
            'expectedMaterialBatchesAfterRuntimeMerge': 6,
        },
        'totals': {
            'componentCount': len(component_entries),
            'sourcePrimitiveCount': total_primitives,
            'vertexCount': total_vertices,
            'triangleCount': total_triangles,
            'gameBounds': {'min': rounded(overall_min), 'max': rounded(overall_max)},
        },
        'components': component_entries,
    }


def canonical_json(value: Any) -> str:
    return json.dumps(value, indent=2, ensure_ascii=False) + '\n'


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument('--glb', type=Path, required=True)
    parser.add_argument('--oracle', type=Path, required=True)
    parser.add_argument('--write', action='store_true', help='write/update the oracle instead of verifying it')
    args = parser.parse_args()
    actual = build_oracle(args.glb.resolve())
    if args.write:
        args.oracle.parent.mkdir(parents=True, exist_ok=True)
        args.oracle.write_text(canonical_json(actual), encoding='utf-8')
        print(json.dumps({'status': 'written', 'oracle': str(args.oracle), 'totals': actual['totals'], 'sourceSha256': actual['source']['sha256']}, indent=2))
        return 0
    expected = json.loads(args.oracle.read_text(encoding='utf-8'))
    if actual != expected:
        # Give a concise, deterministic failure rather than silently refreshing the expected data.
        actual_text = json.dumps(actual, sort_keys=True, separators=(',', ':'), ensure_ascii=False)
        expected_text = json.dumps(expected, sort_keys=True, separators=(',', ':'), ensure_ascii=False)
        mismatch = next((index for index, pair in enumerate(zip(actual_text, expected_text)) if pair[0] != pair[1]), min(len(actual_text), len(expected_text)))
        raise SystemExit(f'component oracle mismatch at canonical character {mismatch}; run with --write only after explicit source review')
    print(json.dumps({'status': 'passed', 'components': actual['totals']['componentCount'], 'primitives': actual['totals']['sourcePrimitiveCount'], 'triangles': actual['totals']['triangleCount'], 'sourceSha256': actual['source']['sha256']}, indent=2))
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
