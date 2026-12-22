99½ REBORN — Pass 59 / Build 068
Runtime: 0.65.0-full-map-p068
Baseline: user-supplied Pass 58 full website, all 351 files verified against the saved release.

North Berwick R1 is integrated into the existing renderer and game. The full
98.8 km² town has streamed terrain, 2,748 buildings, mapped roads, water,
railway and vegetation. Downtown terrain reaches a 0.5 m sample grid;
regional terrain reaches 4 m, with coarser distance levels. These sample
spacings are not claims of surveyed horizontal accuracy.

The original fixed-step horizontal vehicle simulation, car, Blackwater,
story activities, input modes, memories and local save keys are retained.
Car presentation follows ground and modeled road decks. This is not a
replacement suspension or 3D rigid-body physics engine.

Detailed map files load from this site on demand. The game caches a bounded shell
separately when browser storage is available; an initial connection is
needed for uncached map areas.
The Pass 58 standalone ZIP remains an explicitly historical archive.

Public sources, distinctions and licenses: /full-map/
Engineering verification: /full-map/verification.json
Older audit pages and pixel baselines describe their original passes.
Physical hardware performance and owner visual acceptance are not inferred.

Verification: 177 focused runtime checks, 13 tooling checks, 53 JavaScript
syntax checks, and structural validation of all 906 GLB files passed.
Live preview map rendering, short movement, photo capture, activity/garage
transitions and save persistence were checked. The cloud browser reported
Quota exceeded during offline-shell installation; the error is surfaced,
controls recover and saves remain intact. Successful offline installation
and live worker upgrade are not qualified by that browser check.

Cache revision 1 (f59fullmap68a): nine mutable game JSON requests now use
runtime-qualified URLs with revalidation. This prevents older town data
and player-flow contracts from being reused alongside the new scripts.
Complete service-worker generations, map asset caching and save handling
remain in place. Final production retest is recorded in the deployment receipt.
Required town contracts now have a bounded 60-second body-transfer budget;
the larger world JSON keeps its 120-second budget. This addresses observed
cold production transfers that exceeded the old 12-second contract limit.
