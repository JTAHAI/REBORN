# North Berwick Free Drive world — full R1 map

The current `world.json` uses OpenStreetMap road/path centerlines and Microsoft Global ML Building Footprints, with 2022 USGS lidar-supported building heights and exact source-to-game coordinate conversion. The earlier E911/ESCB road/building database has been replaced in the current world data. Retained narrative landmarks, districts and procedural context remain game-authored material; they are not survey evidence.

The streamed R1 scene includes USGS 2022 terrain/lidar-derived geometry, 2025 USDA NAIP imagery, Microsoft building outlines and openly licensed OSM vector layers. Facades, canopy appearance, road widths, bridge presentation and other modeled details are explicitly inferred.

Visible map credit: **© OpenStreetMap contributors · NAIP imagery provided by USDA Farm Service Agency · USGS 3DEP / NV5 Geospatial · Microsoft · Maine Office of GIS**. Link OSM credit to https://www.openstreetmap.org/copyright .

- [Full R1 source credits, dates and interpretation](full-map/CREDITS.md)
- [Public OSM-derived source offer](full-map/sources/North_Berwick_OSM_Derived_Source_R1.zip)
- [ODbL source-offer notice](full-map/licenses/OSM_USE_AND_SOURCE_OFFER.md)
- [Microsoft CDLA-Permissive-2.0 license](full-map/licenses/Microsoft_CDLA_Permissive_2.0.txt)

## Facade atlas licensing

`facades-atlas.webp` is a cropped and color-normalized derivative atlas assembled from
eight openly licensed Wikimedia Commons photographs. Exact source pages, authors, dates,
and licenses are recorded in `facades-atlas.json`. The combined atlas is distributed under
**CC BY-SA 4.0**, without changing the attribution or license obligations of any source image.

The in-game cells currently used for landmark facades include:

- North Berwick Town Hall — User:Magicpiano — CC BY-SA 4.0
- Mary R. Hurd House / Hurd Manor — Magicpiano — CC BY-SA 3.0
- Olde Woolen Mill — Kalki — CC BY-SA 4.0

The atlas also retains reference cells for the 1893 Commercial Block, North Berwick
National Bank, First Baptist Church, Hussey Company Museum, and J. L. Prescott House.
