'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const workspace = path.resolve(__dirname, '..');
const MapCollision = require(path.join(workspace, 'src/website/play/full-map-collision.js'));
const C = require(path.join(workspace, 'src/website/play/core-simulation.js'));
const source = JSON.parse(fs.readFileSync(path.join(workspace, 'src/website/play/assets/worlds/north-berwick/world.json'), 'utf8'));
const reference = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/full-map-footprint-oracle.json'), 'utf8'));
const continuity = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/full-map-landmark-continuity.json'), 'utf8'));
const world = C.createNorthBerwickWorld(source);
const router = new C.ReleaseUX.Router(world);
const byId = new Map(world.buildings.map(b => [b.id, b]));
const bruteWorld = { ...world, roadSpatialIndex: null };
const checks = [], measurements = {};

function test(name, fn) {
  const start = performance.now();
  try {
    fn(); checks.push({ name, status: 'passed', milliseconds: Math.round(performance.now() - start) });
    console.log(`PASS ${name}`);
  } catch (error) {
    checks.push({ name, status: 'failed', error: error.stack || String(error) });
    console.error(`FAIL ${name}\n${error.stack || error}`); process.exitCode = 1;
  }
}
function close(actual, expected, tolerance = 1e-9) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} differs from ${expected} by more than ${tolerance}`);
}

test('full town source is active with every mapped footprint and retained road segment', () => {
  assert.ok(source.fullMap && world.fullMap);
  assert.equal(source.buildings.length, 2748);
  assert.equal(world.buildings.length, 2748);
  assert.equal(new Set(world.buildings.map(b => b.id)).size, 2748);
  assert.ok(world.buildings.every(b => Array.isArray(b.surveyPolygons)));
  const expected = source.roads.reduce((sum, r) => sum + r.lines.reduce((n, line) => n + line.slice(1).filter((p, i) => Math.hypot(p[0] - line[i][0], p[1] - line[i][1]) > .01).length, 0), 0);
  assert.equal(expected, 9303);
  assert.equal(world.roads.length, expected);
  assert.equal(router.roads.length, expected);
  measurements.source = { features: source.roads.length, roadSegments: expected, buildingFootprints: world.buildings.length };
});

test('runtime widths retain the source narrow paths and match the mapped road surfaces', () => {
  let index = 0, narrowSegments = 0;
  for (const feature of source.roads) for (const line of feature.lines) for (let i = 1; i < line.length; i++) {
    if (Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]) <= .01) continue;
    const road = world.roads[index++];
    assert.equal(road.x1, line[i - 1][0]); assert.equal(road.z1, line[i - 1][1]);
    assert.equal(road.x2, line[i][0]); assert.equal(road.z2, line[i][1]);
    close(road.width, feature.widthM);
    if (feature.widthM < 1.6) narrowSegments++;
  }
  assert.ok(narrowSegments > 0, 'Fixture must include narrow mapped paths.');
  close(Math.min(...world.roads.map(r => r.width)), 1.2);
  measurements.narrowRoadSegments = narrowSegments;
});

test('actual narrow road grid misses remain fixed at four and eight metre query margins', () => {
  const repros = [
    { x: 3401.1674073, z: 3455.9897386, margin: 4, name: 'North Berwick service' },
    { x: 4175.4172281, z: 3967.1956840, margin: 8, name: 'Driveway' },
  ];
  for (const q of repros) {
    const fast = C.roadAt(world, q.x, q.z, q.margin), brute = C.roadAt(bruteWorld, q.x, q.z, q.margin);
    assert.ok(brute, `Reference query must intersect ${q.name}.`);
    assert.equal(brute.name, q.name); assert.equal(fast, brute);
  }
});

test('indexed road queries equal brute force across actual road edges and grid crossings', () => {
  let compared = 0;
  for (const road of world.roads.filter((_, i) => i % 17 === 0)) {
    const dx = road.x2 - road.x1, dz = road.z2 - road.z1, length = Math.hypot(dx, dz);
    const samples = [0, .25, .5, .75, 1];
    for (const [origin, delta] of [[road.x1, dx], [road.z1, dz]]) {
      if (!delta) continue;
      for (let cell = Math.ceil(Math.min(origin, origin + delta) / 128); cell <= Math.floor(Math.max(origin, origin + delta) / 128); cell++) {
        const t = (cell * 128 - origin) / delta;
        if (t >= 0 && t <= 1) samples.push(t);
      }
    }
    for (const t of samples) for (const side of [-1, 1]) for (const margin of [0, 4, 8]) {
      const offset = road.width / 2 + margin - .01;
      const x = road.x1 + dx * t - side * dz / length * offset;
      const z = road.z1 + dz * t + side * dx / length * offset;
      const fast = C.roadAt(world, x, z, margin), brute = C.roadAt(bruteWorld, x, z, margin);
      assert.equal(fast, brute, `${road.name} margin=${margin} x=${x} z=${z}`); compared++;
    }
  }
  assert.ok(compared > 15000);
  measurements.indexedRoadQueriesCompared = compared;
});

test('Meehan Lane retains the sub-half-metre junction instead of a kilometre detour', () => {
  const route = router.route({ x: 2380.4406, z: 7236.2268 }, { x: 2396.8766, z: 7247.8589 });
  assert.equal(route.ok, true, route.reason);
  close(route.distanceM, 20.140810169865475, 1e-6);
  assert.ok(route.segments.every(s => s.road === 'Meehan Lane'));
  assert.ok(route.segments.some(s => s.length > .45 && s.length < .47));
  close(route.segments.reduce((sum, s) => sum + s.length, 0), route.distanceM);
  measurements.meehanLaneRouteM = route.distanceM;
});

test('all 2748 exact footprints are enclosed by their broad phase boxes and spatial hash', () => {
  let vertices = 0;
  for (const building of world.buildings) {
    const aabb = C.footprintAabb(building);
    for (const polygon of building.surveyPolygons) for (const ring of polygon) for (const [x, z] of ring) {
      assert.ok(x >= aabb.minX - .00011 && x <= aabb.maxX + .00011 && z >= aabb.minZ - .00011 && z <= aabb.maxZ + .00011, `${building.id} has an unindexed vertex.`);
      assert.ok(world.hash.query(x, z, .001).has(building), `${building.id} absent from its vertex hash query.`);
      vertices++;
    }
  }
  measurements.footprintVerticesIndexed = vertices;
});

test('courtyard holes remain empty and contact normals point into the open courtyard', () => {
  const building = { x: 10, z: 10, w: 20, d: 20, yaw: 0, surveyPolygons: [[[[0, 0], [20, 0], [20, 20], [0, 20], [0, 0]], [[8, 8], [8, 12], [12, 12], [12, 8], [8, 8]]]] };
  assert.equal(C.pointInFootprint(building, 3, 3), true);
  assert.equal(C.pointInFootprint(building, 10, 10), false);
  assert.equal(C.circleFootprintContact(building, 10, 10, 1.16), null);
  const hit = C.circleFootprintContact(building, 8.5, 10, 1.16);
  assert.ok(hit); close(hit.normalX, 1); close(hit.normalZ, 0); close(hit.penetration, .66);
  assert.equal(C.circleFootprintContact(building, 8.5 + hit.penetration + 1e-5, 10, 1.16), null);
  assert.equal(C.segmentIntersectsFootprint(building, { x: 9, z: 10 }, { x: 11, z: 10 }), false);
  assert.equal(C.segmentIntersectsFootprint(building, { x: -1, z: 10 }, { x: 10, z: 10 }), true);
});

test('3144 footprint classifications agree with the independent Shapely oracle', () => {
  let queries = 0, hits = 0;
  assert.equal(reference.oracle.sourceRevision, source.dataRevision);
  for (const item of reference.cases) {
    const building = byId.get(item.id); assert.ok(building);
    for (const q of item.queries) {
      const contact = C.circleFootprintContact(building, q.x, q.z, q.radius);
      assert.equal(!!contact, q.expect, `${item.id} query ${JSON.stringify(q)}`);
      if (contact) { close(Math.hypot(contact.normalX, contact.normalZ), 1, 1e-9); assert.ok(contact.penetration >= 0); hits++; }
      queries++;
    }
  }
  assert.equal(queries, 3144);
  measurements.polygonOracle = { library: reference.oracle.library, version: reference.oracle.version, footprints: reference.cases.length, queries, contacts: hits };
});

test('real concave building corners resolve both adjoining wall contacts', () => {
  const repros = [
    { id: 'nbb_00105', x: 4334.412781612947, z: 765.1050503797812 },
    { id: 'nbb_00294', x: -4298.5819725, z: -3711.9289964 },
  ];
  for (const q of repros) {
    const building = byId.get(q.id), first = C.circleFootprintContact(building, q.x, q.z, 1.16);
    assert.ok(first); assert.equal(C.pointInFootprint(building, q.x, q.z), false);
    const onePush = { x: q.x + first.normalX * (first.penetration + 1e-5), z: q.z + first.normalZ * (first.penetration + 1e-5) };
    assert.ok(C.circleFootprintContact(building, onePush.x, onePush.z, 1.16), 'Regression fixture must require another wall contact.');
    const car = C.createCar(q.x, q.z); C.resolveWorld(car, world);
    assert.equal(C.circleFootprintContact(building, car.x, car.z, 1.16), null, q.id);
    assert.ok(Number.isFinite(car.x) && Number.isFinite(car.z));
  }
});

test('fixed-step physics stops at a diagonal municipal edge inside the rectangular bounds', () => {
  assert.ok(world.surveyBoundary && Array.isArray(world.surveyBoundary.surveyPolygons));
  let sample = null;
  outer: for (const polygon of source.boundary) for (const ring of polygon) for (let i = 1; i < ring.length; i++) {
    const a = ring[i - 1], b = ring[i], dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz);
    if (length < 40 || Math.abs(dx) < 1 || Math.abs(dz) < 1) continue;
    for (const t of [.5, .25, .75]) {
      const x = a[0] + dx * t, z = a[1] + dz * t;
      if (x < world.bounds.minX + 25 || x > world.bounds.maxX - 25 || z < world.bounds.minZ + 25 || z > world.bounds.maxZ - 25) continue;
      for (const sign of [-1, 1]) {
        const nx = -dz / length * sign, nz = dx / length * sign;
        const inside = { x: x - nx * .03, z: z - nz * .03 }, outside = { x: x + nx * .03, z: z + nz * .03 };
        if (!MapCollision.contains(world.surveyBoundary, inside.x, inside.z) || MapCollision.contains(world.surveyBoundary, outside.x, outside.z)) continue;
        if ([...world.hash.query(x, z, 3)].some(b => C.circleFootprintContact(b, x, z, 3))) continue;
        sample = { ...inside, nx, nz }; break outer;
      }
    }
  }
  assert.ok(sample, 'Actual municipal polygon must provide a clear diagonal boundary test point.');
  const make = () => Object.assign(C.createCar(sample.x, sample.z, Math.atan2(sample.nx, -sample.nz)), { vx: sample.nx * 12, vz: sample.nz * 12, distance: 123 });
  const control = make(); C.stepCar(control, {}, { ...world, surveyBoundary: null }, C.DT);
  assert.equal(MapCollision.contains(world.surveyBoundary, control.x, control.z), false, 'Control must cross the municipal edge without hitting rectangular bounds.');
  const guarded = make(); C.stepCar(guarded, {}, world, C.DT);
  assert.equal(guarded.boundaryBlocked, true); close(guarded.x, sample.x); close(guarded.z, sample.z);
  close(guarded.vx, 0); close(guarded.vz, 0); close(guarded.forwardSpeed, 0); close(guarded.lateralSpeed, 0); close(guarded.distance, 123);
  assert.equal(MapCollision.contains(world.surveyBoundary, guarded.x, guarded.z), true);
  measurements.municipalBoundary = { start: { x: sample.x, z: sample.z }, uncontrolledCrossing: { x: control.x, z: control.z }, fixedStepSeconds: C.DT };
});

test('all fifteen narrative landmarks keep their pins and reachable mapped approaches', () => {
  assert.equal(world.landmarks.length, 15); assert.equal(continuity.landmarks.length, 15);
  const routes = [];
  for (const original of continuity.landmarks) {
    const landmark = world.landmarks.find(l => l.id === original.id); assert.ok(landmark, original.id);
    close(landmark.x, original.x); close(landmark.z, original.z);
    const route = router.route(world.spawn, landmark); assert.equal(route.ok, true, `${landmark.id}: ${route.reason}`);
    assert.ok(Number.isFinite(route.distanceM) && route.distanceM >= 0);
    routes.push({ id: landmark.id, distanceM: route.distanceM, approachM: route.approachM });
  }
  measurements.landmarkRoutes = routes;
});

test('landmark buildings retain authored frontage and Town Office uses its containing footprint', () => {
  for (const original of continuity.landmarks.filter(l => l.frontRoad || Number.isFinite(l.frontYaw))) {
    const building = world.buildings.find(b => b.landmarkId === original.id); assert.ok(building, original.id);
    if (original.frontRoad) assert.equal(building.frontRoad, original.frontRoad, original.id);
    if (Number.isFinite(original.frontYaw)) close(building.frontYaw, original.frontYaw);
  }
  const townOffice = world.buildings.find(b => b.landmarkId === 'town-office-police');
  const pin = world.landmarks.find(l => l.id === 'town-office-police');
  assert.equal(townOffice.id, 'nbb_02080'); assert.equal(C.pointInFootprint(townOffice, pin.x, pin.z), true);
  assert.equal(byId.get('nbb_02078').landmarkId, null);
});

test('all six Echo anchors have clear reachable roads and preserved maintained frontages', () => {
  const anchors = C.EchoRoads.bind(world); assert.equal(anchors.length, 6);
  assert.equal(new Set(anchors.map(a => a.id)).size, 6);
  for (const anchor of anchors) {
    assert.equal(C.EchoRoads.roadPointClear(world, anchor.point), true, anchor.id);
    assert.equal(MapCollision.contains(world.surveyBoundary, anchor.point.x, anchor.point.z), true, anchor.id);
    assert.equal(anchor.point.road, anchor.building.frontRoad, anchor.id);
    assert.equal(router.route(world.spawn, anchor.point).ok, true, anchor.id);
  }
  assert.equal(anchors.find(a => a.id === 'town-office-police').point.road, 'Main Street');
  assert.equal(anchors.find(a => a.id === 'cumberland-farms').point.road, 'Main Street');
  measurements.echoAnchors = anchors.map(a => ({ id: a.id, buildingId: a.building.id, road: a.point.road, distanceFromLandmark: a.point.distanceFromLandmark }));
});

const failed = checks.filter(c => c.status === 'failed').length;
const report = {
  schema: 'reborn-full-map-collision-regression-v1', runtime: C.VERSION, dataRevision: source.dataRevision,
  scope: 'Current candidate simulation and survey collision modules, actual shipped full-town world, independently frozen Shapely classification oracle, and retained Pass58 narrative pin/frontage fixtures.',
  measurements, checks, summary: { passed: checks.length - failed, failed },
};
const evidence = path.join(workspace, 'evidence/full-map-collision.json');
fs.mkdirSync(path.dirname(evidence), { recursive: true });
fs.writeFileSync(evidence, JSON.stringify(report, null, 2) + '\n');
console.log(`SUMMARY ${checks.length - failed}/${checks.length} full-map collision tests passed`);
