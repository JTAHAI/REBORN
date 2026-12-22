# North Berwick runtime map

This package is the browser runtime export of North Berwick Map R1. The original R1 source archives remain unchanged. It contains the entire mapped town, with spatial streaming and multiple terrain resolutions. It is independent of a particular renderer or game engine.

## Asset contract

`manifest.json` is the entry point. Its flattened `assets` array contains 906 ordinary, uncompressed glTF 2.0 GLBs. Each record has `id`, `path`, `layer`, `bounds` and `triangles`. Bounds are `[minX,minY,minZ,maxX,maxY,maxZ]` in metres. Terrain records also have `group`, `lod`, `spacing_m` and `replaceGroup`.

Buildings, facades, roads, water, rail, street furniture and vegetation are partitioned into 1,024-metre sectors. All original source triangles are retained. Mesh primitives are merged by material within each sector to reduce draw calls. Standard attributes are float32 POSITION, NORMAL and TEXCOORD_0 where present, with uint32 triangle indices. All referenced textures are local files shared by URL. There is no mesh-compression decoder dependency.

The source coordinate system is EPSG:6348, NAD83(2011) / UTM 19N, with NAVD88 elevation. Runtime coordinates are X=easting-349000, Y=elevation, Z=4792000-northing. Node placement is already present in each GLB. Terrain GLBs can use either node translation or already-transformed positions; apply node transforms exactly once.

Terrain levels:

- Regional 16 m: 122 spatial sectors for the full-town foundation.
- Regional 4 m: 122 finer sectors with the downtown transition ring merged into the appropriate replacement sectors.
- Downtown: 36 sectors at each of 8 m, 2 m, and 0.5 m mesh spacing.

Keep a coarser terrain sector until its replacement is loaded. Do not render overlapping resolutions of a sector indefinitely. Downtown terrain fills the deliberate downtown hole in regional terrain. Whole-town coverage requires the downtown base tiles as well as regional base tiles. The output spacing is not a claim about survey measurement accuracy.

For road surface queries, identify primitive groups by `materials[primitive.material].name`. Tile node names refer to the spatial tile; surface material names distinguish asphalt, gravel, paths, bridge decks, bridge rails and inferred markings. Exclude rails and markings when looking up a driving surface.

## Existing Reborn coordinate frame

`game_projection` defines a normalized quadratic fit into the existing Reborn equirectangular coordinates. Define u=(nativeX-6528)/10000 and v=(nativeZ+8512)/10000. Dot the six terms [1,u,v,u*u,u*v,v*v] with the x and z coefficient vectors. Independent random samples have a maximum fit discrepancy of approximately 1.05 cm relative to a pyproj coordinate transformation. This measures transformation approximation only, not map survey accuracy.

`game_affine` is a useful initial estimate for an inverse iteration. Its maximum whole-town discrepancy is 8.66 m, so it should not be used as the final rendering or collision transform. Two Newton iterations from that seed can invert the quadratic for height sampling.

## Height and collision data

Height files are little-endian Uint16 arrays, in row-major order. Rows progress south, columns progress east. Use `minX`, `minZ`, `step`, `width` and `height` from the descriptor. Decode elevation as value*0.01 metres; 65535 indicates no valid municipal sample. The maximum quantization discrepancy against the supplied 4 m source is about 0.00501 m. This is storage quantization only.

`heightfields.region16m` and `region8m` provide small full-town sampling grids. `detail4m` supplies local grids for closer terrain sampling. `downtown` includes the 2 m and 0.5 m reconstructed ground grids matching the terrain meshes. Do not interpolate the 65535 marker as an elevation. Keep valid loaded data when changing resolution.

`collision/buildings.json` retains all 2,748 footprint polygons in native X/Z coordinates, with height source and approximate ground/roof elevation. The model source contains no modeled building interiors. `collision/bridge_decks.json` gives the 23 bridge-tagged road centerlines, width assumptions and modeled approach-derived centerline surface elevations; these are useful before a nearby road mesh is available. Its points are [nativeX,nativeZ,elevation]. Loaded road triangles should govern the actual rendered deck surface.

`collision/roads.json` preserves the mapped road/path centerlines and properties. It includes driveways, tracks and paths as well as public roads; highway, access and surface properties remain available for game rules.

## Source and appearance limits

The runtime preserves R1's 2022 elevation and lidar-based roof reconstruction and its 2025 NAIP aerial textures. Facade details, road widths and markings, bridge presentation, and canopy shapes are modeled or inferred. Per-building evidence remains in `building_index.json` and the collision records. Do not describe generic facades or tree proxies as photographed architecture or a measured tree inventory.

Keep CREDITS.md, licenses, and relevant source metadata when redistributing. OSM-derived machine-readable layers are supplied in `sources`; the source release in the user's saved files also preserves the broader GIS rebuild inputs.

## Validation

`runtime-validation.json` records structural checks across every GLB, texture-path resolution, finite vertex data, index bounds, heightfield decoding, independent projection tests and footprint counts. The largest runtime file is 14,210,284 bytes, below a 25 MiB individual asset ceiling. The complete highest-detail runtime dataset is about 1.09 GB; a browser should stream nearby sectors rather than download all assets at startup. This file-size check is not a browser frame-rate benchmark.
