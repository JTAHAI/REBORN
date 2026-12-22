# 99½ REBORN Pass 58 workspace

Authoritative runtime: `0.64.0-world-atmosphere-p067`

This is the canonical local source for Pass 58 / Build 067. It retains the exact Pass 57 package as rollback input and builds the website and standalone game deterministically.

- `python tools/finalize_source.py` refreshes exact source hashes and the offline shell.
- `python tools/run_ga_gate.py` runs the fail-closed aggregate gate.
- `npm run build` builds the six deterministic artifacts.
- `npm run validate` validates the exact release bytes.
