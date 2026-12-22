# Credits, source dates and reuse

**North Berwick Map R1 — reusable geographic asset project**

Prepared December 21, 2026. This is a reusable geographic reconstruction assembled from public/open source data and explicitly procedural appearance. It combines observations from different years. It is not a single-date survey, a cadastral model or a complete architectural record.

## Display credit

For the viewer and shared map renders, retain the following credit and link the OSM portion to its copyright page:

**© OpenStreetMap contributors · NAIP imagery provided by USDA Farm Service Agency · USGS 3DEP / NV5 Geospatial · Microsoft · Maine Office of GIS**

Additional USGS NHD hydrography is credited below. The full source-specific terms in `licenses/` and evidence in `metadata/source_evidence/` accompany this project. The data sources have different licenses; the combined project is not labelled entirely public domain or CC0.

## Source and date register

| Component | Source observations and dates | Reuse terms and credit |
|---|---|---|
| Terrain and LiDAR-supported roof measurements | USGS `ME_SouthCentral_B22 / ME_SouthCentral_1_B22`; acquisition **April 7–21, 2022**. The standard DEM publication date is 2024, which is not the acquisition date. | USGS 3DEP public domain. Credit **USGS and NV5 Geospatial**; NOAA Office for Coastal Management provides catalog/access support. |
| Aerial ground/roof appearance | USDA NAIP source quarter-quads acquired **August 11 or September 20, 2025**, verified native 0.30 m pixels. Downtown texture is a 0.30 m source-resolution export; regional texture is resampled to about 4.15 m pixels. | Source-specific metadata explicitly says public domain, reproducible without permission or fee. Requested credit: **NAIP imagery provided by USDA Farm Service Agency**. |
| Building footprint outlines and retained ML fallback heights | Microsoft GlobalMLBuildingFootprints. Selected index version **November 12, 2026**; the acquisition date of the particular North Berwick footprint imagery is **not established**. Index date is not ground-observation date. | **Community Data License Agreement — Permissive 2.0**. Exact license and Microsoft attribution are included. |
| Roads, rail alignments, water/landcover outlines and mapped object locations | OpenStreetMap extract retrieved **December 21, 2026**. Individual edit timestamps are preserved; they are not field-survey dates. | **Open Database License 1.0**, **© OpenStreetMap contributors**. Preserve attribution and applicable database/share-alike obligations. |
| Additional hydrography | USGS National Hydrography Dataset. Per-feature database revision dates are retained. The three downtown waterbody records carry **2005 revision dates**, not current water-level or shoreline observations. | USGS public domain. Credit **U.S. Geological Survey, National Hydrography Dataset**. |
| Municipality clipping boundary | Maine Town and Townships Boundary Polygons Dissolved Feature, retrieved December 21, 2026. A mapping-scale boundary, not a new legal boundary survey. | Provider permits private/commercial use with attribution. Required credit: **Maine Office of GIS**. Full accuracy, risk and **1:24,000 scale limitation** wording is retained. |
| Source project's optional standalone viewer | **Three.js 0.180.0** was used by the original R1 editing/viewer project. Reborn uses its own native WebGL runtime adapter. | The retained source-viewer notice is **MIT License**, copyright © 2010–2025 three.js authors. Exact notice is included. |

The canonical terrain uses the **2022 South Central Maine project**, including the official 1 m DEM used as downtown fallback. The older mixed-year Maine mosaic explored in the starter research is not the canonical terrain. An optional 2018 comparison orthophoto belongs to the broader source research; it is not the 2025 texture used by the main scene.

## Measured support and procedural appearance

The town's 2,748 source building footprints supply real mapped outlines. Per-building metadata separates **LiDAR-supported heights/planes**, **Microsoft ML height estimates**, and **procedural height fallbacks**. A supported height does not mean every roof triangle, eave or ridge was independently observed. Supported roof regions, extrapolated edge fill and fallback regions remain documented separately. The downtown uses the original full-density 2022 LAZ tile; regional building fitting uses a selected, reduced EPT subset. That regional subset is not a full-resolution town-wide point cloud.

Roof colors are sampled from the **2025 aerial imagery**, so they can differ from the **2022 roof geometry**. Neutral wall finishes, window/door patterns, trim and entrance hints are generated appearance. They are not ground-level photographs, architectural elevations or observed interior details. The optional facade layer is separate so it can be hidden or replaced.

The vegetation layer contains **32,243 canopy-derived clump proxies**, not 32,243 surveyed individual trees. Regional heights use observed surfaces from a reduced 2022 EPT subset; downtown heights use directly supported DSM minus DTM. The source returns are primarily unclassified/ground data, **not a verified class-5 vegetation inventory**. Spatial exclusions reduce building/road/water contamination but cannot prove species or individual-tree identity. Crown shape, radius, density, visual variety and apparent trunks are procedural. No species or surveyed trunk-position claim is made. See `metadata/source_evidence/CANOPY_PROVENANCE.json` and `CANOPY_VALIDATION.json`.

Road and rail plan geometry is mapped source data. Road widths, generic lane/edge markings, bridge thickness/rails, sleeper spacing and street-object models are inferred construction choices. Rail gauge is explicitly tagged 1,435 mm on the modeled track features. Water-polygon boundaries are mapped; stream surface widths and locally modeled water levels are not a bank or hydrological survey. The layer records in `metadata/` identify these distinctions feature by feature.

## OpenStreetMap attribution and source availability

OSM data and the clipped/reprojected OSM-derived databases remain available under **ODbL 1.0**. Publicly shown images or other produced works require associated attribution. Public use of a derivative database, including public use through a produced work, also carries the license's applicable share-alike and machine-readable access conditions. Rendering or converting geometry to GLB does not automatically remove database obligations from extractable source-derived geographic content. The software itself and independent source datasets retain their own terms. See `licenses/OSM_USE_AND_SOURCE_OFFER.md` and the full license.

The public source offer is [North_Berwick_OSM_Derived_Source_R1.zip](sources/North_Berwick_OSM_Derived_Source_R1.zip), served alongside this map. It contains the final OSM vectors, derived road masks, source/width/bridge records, the canopy placement database and relevant alteration algorithms. The individual [road vectors](sources/north_berwick_osm_road_centerlines_utm19.geojson), [rail vectors](sources/north_berwick_osm_railways_utm19.geojson), [water vectors](sources/north_berwick_osm_water_polygons_utm19.geojson), [mapped object locations](sources/north_berwick_osm_map_points_utm19.geojson), [road masks](sources/road_surface_masks_utm19.geojson) and [runtime asset manifest](manifest.json) are also directly accessible. The wider GIS source archives remain a separate source-project delivery; obtaining them from a private saved-file account is not required to obtain this OSM-derived source offer. Preserve public access to this source offer when redistributing the map.

Use the full attribution link: <https://www.openstreetmap.org/copyright>. Data-form distributions should also link directly to <https://opendatacommons.org/licenses/odbl/1-0/>. Retain the license notice in relevant documentation and source-layer metadata.

## Primary source links and evidence

- **USGS 3DEP availability and reuse:** <https://www.usgs.gov/3d-elevation-program/>. The USGS states that 3DEP products are free of charge and without use restrictions. The federal 1 m DEM catalog identifies them as public domain: <https://catalog.data.gov/dataset/1-meter-digital-elevation-models-dems-usgs-national-map-3dep-downloadable-data-collection>.
- **Exact LiDAR project catalog:** <https://www.fisheries.noaa.gov/inport/item/71691/full-list>. This supplies the April 2022 acquisition interval, original horizontal/vertical reference information and USGS/NV5 credit. Actual source tile URLs and processing are preserved in `metadata/source_evidence/TERRAIN_PROVENANCE.json` and the downtown/roof records.
- **USDA NAIP service:** <https://apps.geo.fpac.usda.gov/geo-imagery/rest/services/naip/conus_naip/ImageServer>. Specific native resolution: <https://apps.geo.fpac.usda.gov/geo-imagery/rest/services/naip/conus_naip/ImageServer/61158/info?f=json>. Specific public-domain statement: <https://apps.geo.fpac.usda.gov/geo-imagery/rest/services/naip/conus_naip/ImageServer/61158/info/keyProperties?f=json>. These exact responses and all nine source quarter-quad dates/resolutions are preserved in `metadata/source_evidence/`.
- **Microsoft data and license statement:** <https://github.com/microsoft/GlobalMLBuildingFootprints/blob/main/README.md>. Full agreement: <https://cdla.dev/permissive-2-0/>. The exact selected data URLs and ML-height caveats are preserved in `buildings_microsoft_provenance.json`.
- **OSM attribution and license:** <https://www.openstreetmap.org/copyright> and <https://opendatacommons.org/licenses/odbl/1-0/>. Queries, clipping and filtered attributes are in `osm_vectors_provenance.json`.
- **USGS NHD:** <https://hydro.nationalmap.gov/arcgis/rest/services/nhd/MapServer>. Specific acquisition/coverage notes are in the NHD provenance JSONs.
- **Maine municipality boundary:** <https://www.arcgis.com/sharing/rest/content/items/b0c7b943162f45e48b3a829b7f35709a?f=json>. The exact provider terms are preserved in `Maine_boundary_item.json` and `licenses/Maine_Office_of_GIS_Boundary_Terms.txt`.
- **Three.js versioned license:** <https://github.com/mrdoob/three.js/blob/r180/LICENSE>. The installed package manifest and exact MIT license were copied locally.

## Reuse boundaries

Keep the Microsoft license text when sharing its data, including modified data. Its section 3 separately addresses computational Results; this notice does not assume every redistributed footprint database is merely a Result. Keep the MIT copyright and permission notice with the Three.js software. Public-domain USGS/NAIP data do not transfer a new restrictive license to those original observations, while other combined components retain their own terms.

Restricted Maine E911 partner datasets and proprietary Vexcel raster imagery were not embedded. Microsoft's separately released open footprint data can derive from vendor imagery under Microsoft's published data license; no reuse right to the underlying proprietary images is asserted. Parcel owner records, private contact information, residential interiors and a photographic facade survey are not part of this source set.

The supplied source dates, method flags and provider limitations should remain with reused assets. Do not represent the scene as a fully measured current-condition survey or use the imagery pixel spacing as an absolute accuracy guarantee.
