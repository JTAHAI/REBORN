# OpenStreetMap data and source offer

**© OpenStreetMap contributors**  
<https://www.openstreetmap.org/copyright>  
**Open Database License 1.0 (ODbL)**  
<https://opendatacommons.org/licenses/odbl/1-0/>

The OSM-derived source data in this project include clipped/reprojected roads and paths, rail alignments, hydrography, landcover, mapped object locations and their selected attributes. Inferred road/water envelopes, source-feature records and vegetation exclusions/placements use these inputs. These data retain their ODbL source identity. Other independently supplied datasets remain separately identified.

Relevant distinctions in the full license:

- **Section 4.2:** Conveyed databases/derivative databases retain license and rights notices.
- **Section 4.3:** Publicly used Produced Works need an associated notice identifying the database and its license. Keep visible map/render attribution.
- **Sections 4.4 and 4.6:** Public use of a Derivative Database, including through a Produced Work made from it, carries applicable share-alike and machine-readable source/alteration availability obligations.
- **Section 4.5:** Independent components in a Collective Database and the act of creating a Produced Work have defined limits to share-alike. This does not erase obligations on the OSM-derived database itself.
- **Section 4.7:** Do not impose restrictions that remove the recipient's ODbL rights without the license's permitted parallel unrestricted distribution.

A rendered image/video and a reusable geospatial database are different forms of output. A GLB may contain extractable geographic geometry; its filename alone does not establish that it is only a Produced Work. This package preserves the machine-readable source and alteration records instead of assuming a format conversion removes obligations.

## Public source offer

[Download North_Berwick_OSM_Derived_Source_R1.zip](../sources/North_Berwick_OSM_Derived_Source_R1.zip). This is a normal public same-origin file in the deployed map, with no account requirement. It contains the final projected OSM vectors, derived road masks, per-feature width/bridge/water/rail records, generated canopy placements and source/exclusion masks, provenance, and relevant alteration algorithms.

The [runtime manifest](../manifest.json) supplies the published GLB and heightfield URLs. Individual machine-readable source layers are in [sources](../sources/north_berwick_osm_road_centerlines_utm19.geojson); the archive provides their complete listed collection without depending on directory browsing. The source offer is distinct from the larger GIS research/source packages and is available independently of any private saved-file service.

Retain this freely accessible source offer with the public derived map. The archive includes full source-specific notices; independent datasets and code retain their own terms.

This explanatory note accompanies the full unchanged license; it does not replace it or grant additional source rights.
