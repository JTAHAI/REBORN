# 99½ REBORN continuation state

Current source: Pass 59 / Build 068 — `0.65.0-full-map-p068`, in `src/website`.

The supplied Pass 58 workspace is the source baseline for the full North Berwick R1 integration. The historical root reconstruction and immutable Build 004 checkpoint remain unchanged. Existing gameplay, local save keys, narrative systems, and the original horizontal fixed-step vehicle simulation remain part of Reborn.

Bulk map assets are restored from the pinned public file inventory with `python tools/download_full_map.py`. Run `npm run restore:historical` before staging the complete website. Build instructions and validation limits are in `docs/FULL_MAP_SOURCE_AND_DEPLOYMENT.md`.

This source branch records engineering work; it does not claim owner visual acceptance, physical-device certification, RC, or GA. `GA_STATUS.json` and earlier evidence remain scoped to their original Pass 58 or earlier releases. Deployment and branch-publication status must be checked from the actual deployment/Git receipts.
