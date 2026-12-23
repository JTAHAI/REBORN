# Build 069 source overlay

This branch is based on the deployed Build 068 North Berwick map source commit `e167af69ba74bf3756ff9e34a0bea71bc5986566`.

`REBORN_BUILD069_SOURCE_OVERLAY.zip` contains the exact source-side Build 069 street-detail and browser fast-start changes produced in the ChatGPT environment on December 22–23, 2026. It contains 55 files and is verified by the embedded `BUILD069_SOURCE_OVERLAY_MANIFEST.json`.

The overlay includes:

- The six-landmark street-detail generators and manifests for Cumberland Farms, the municipal building, William Hill Fire Station, Mill Field gazebo, Kennebunk Savings and the Old Hurd / Olde Woolen Mill exterior.
- Road-edge, vegetation, facade, collision and legacy-detail filtering source.
- The drive-first browser loader, adaptive concurrency and bounded warm-streaming implementation.
- Focused source tests, browser request-boundary validation and desktop-delivery architecture notes.

The overlay deliberately excludes generated GLBs, terrain/imagery masters and the complete 1.3 GB staged website. Those remain in the complete Build 069 project packages and are restored or regenerated through the documented tooling. Normal Git history should not pretend those binaries are source code.

The workflow `.github/workflows/materialize-build069-source.yml` applies this archive to this branch and commits the resulting source files. It does not deploy production.

Manual application:

```bash
python tools/apply_build069_source_overlay.py
python tools/download_full_map.py
python tools/optimize_full_map_startup.py
npm run test:fast-map
```

Overlay SHA-256: `06b9aa7f3535b581c15c1324b8537a89729dec7a51fd2c5b8500064d671ed690`
