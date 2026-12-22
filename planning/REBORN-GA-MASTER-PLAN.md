# 99½ REBORN — full execution path to highly polished GA

**Authoritative starting point:** Pass 37 / Build 046 — Hero Integrity, `0.43.0-hero-integrity-p046`.

**Purpose:** let a new ChatGPT 5.5/5.6 session continue engineering without guessing at history, overwriting the latest runtime with old repository source, or mistaking a long checklist for a finished game. This handoff is model-agnostic; it makes no claim about any model’s ability to certify hardware or automatically approve art.

## 1. The actual situation

The game has a substantial custom engine, real imported MkIV-based geometry, mapped hometown geography, four story chapters, passenger/Echo/workshop/memory systems, a static tribute site, local save protection and offline update machinery. It is not an empty prototype. Its highest-value remaining work is to make those systems coherent, reliable, visually finished and independently testable.

The deeper audit changes the immediate priorities. The original Pass 36 missing-body regression has a Pass 37 protective fix and inherited WebGL evidence; this audit does not assert that the current car is again missing. It does find a test-oracle blind spot, a frame-cap algorithm defect, a map/tool shortcut conflict, rotated-footprint collision mismatch and release-source fragmentation. Those come before additional graphics features.

There are **58 bounded work orders**, an explicit dependency graph, eight required readiness gates plus a separately authorized publication gate, source anchors, acceptance evidence and a next-session operating protocol. These are work orders, not a promise that 58 model turns—or 13 numbered passes—will be sufficient. Large art/physics/test tickets can require several iterations. A ticket stays blocked or incomplete until its acceptance criteria are evidenced.

## 2. Files to use

Start with `START-NEXT-CHAT.txt`, `BASELINE-LOCK.json`, `AUDIT.md` and `GA_STATUS.json`. `WORK-ORDERS.json` is the machine-readable plan; `work-orders/A01.md` through `K02.md` are individually loadable implementation packets. `SOURCE-MAP.md` maps the current monolith to logical components. `SCENARIO-MATRIX.md` defines the cross-system tests. `templates/` defines continuation, defect and device evidence records.

`baseline/` contains the **actual six supplied Pass 37 artifacts**, not links that depend on an earlier chat. The original full website ZIP hash is:

`2cc833246d4e6111b461c6e405992f1e80606b1d1ad7ce0d927239cff23377eb`

The original standalone ZIP hash is:

`cf379bb55b8505de3e6c32962380b9fa46de9a9760ec99eb5419454f2e7f8b34`

Use `python tools/verify_handoff.py` to check this bundle, and `python tools/unpack_baseline.py --output work/pass37` to safely extract its authoritative website. These commands are included utilities. Proposed future npm commands must first be implemented and documented; they are not assumed to exist today.

## 3. Non-negotiable product and safety contract

99½ REBORN remains Justin Tahai’s Buttercup memorial driving game: his 1999.5 MkIV Jetta, rounded MkIV front, owner-specific front-only lower body kit, otherwise factory MkIV body lines. Real owner references outrank generated concept artwork. Personal photographs are reference-only until separately approved for distribution. Do not invent missing reference dimensions, engine/transmission identity, recordings or permissions.

The runtime remains static front-end-only and local-first. No accounts, backend service, advertising, payments, microtransactions, telemetry or mandatory cloud save. Local HTTP serving/build tooling is not a deployed game backend. No required map/image/audio/model API at runtime. No paid infrastructure is introduced by default.

Preserve fixed-step simulation, existing stored keys, the immutable legacy Build 004, established inputs, all advertised content, the dedication and website layout fixes. Preserve **North Berwick for ordinary free drive/passengers/Echo Roads and Blackwater for current chapters/arcade activities**. Moving all activity content into North Berwick is a separate design/migration decision, not an assumed cleanup.

Do not import branding/gameplay from Carpooling to Hell’s Arcade / Procedural Grand Prix or any other project. Do not add cars, multiplayer, economies, new governors or more marketing kits to postpone finishing the current game. Storefront packaging and submissions are separate from a polished web GA.

## 4. The dependency-ordered campaign

### Foundation — first implementation package, suggested Pass 38 / Build 047

Execute A01–A04. Reconcile the latest artifact runtime with the live repository; retain existing tests and asset history; establish a single editable source tree; make the website/play and standalone deterministic products of that source. The observed Pass 35 branch is not a reliable substitute for the supplied Pass 37 artifact merely because its GitHub branch name sounds recent. PR #11 also targets a previous pass branch rather than main. Recheck live refs before any write.

The first checkpoint should be a **behavior-preserving import**, with byte parity to the original playable subtree. The second is the build/test port, with source-to-package provenance. Do not combine a full renderer refactor and major art replacement into this reconciliation. If the environment prevents running browser tests, record that limitation and do not certify the release; continue useful local source/build work that is independent of the blocked gate.

A05 incrementally extracts existing Core/Story/Input/Audio/Vehicle/Renderer boundaries later. This is not a justification for rewriting the engine. A06 makes current metadata and host redirects accurate. All current source and tests must exist in the repository before claiming a repository-reproducible release, but large deployable ZIPs need not live as repeated Git blobs.

### Correctness — next after characterization, not after visual expansion

B03 fixes clock/frame admission semantics; H01 fixes input collisions; B01/B02 establish an independent component oracle and actual image comparisons; D01/D02 preserve world state and correct rotated collision. B04/B05 consolidate existing governor decisions, honest resource estimates and actual pass/draw accounting. B06 proves graphics recovery destructively.

A synthetic scheduler test is not a device benchmark. A screenshot is not an image comparison. A count derived from the submitted geometry is not an independent expected geometry manifest. A material name prefix is not a robust object-priority system. Bake these distinctions into the acceptance runner before large asset changes.

### Visual/driving vertical slice — approve the target before scaling it

Run C01–C06, E01–E04 and D03/D04 with appropriate dependencies. Establish a real owner reference brief and import contract, improve the actual model/materials/animation/LODs, tune ordinary driving and camera behavior, and finish one representative North Berwick drive. Use the current imported model as a base unless a reviewed replacement is demonstrably more faithful and legally usable; never substitute an invented sedan shape to claim “new assets.”

The vertical slice is an actual ten-minute proposed drive, not a slideshow: launch, choose controls, drive town/rural/landmark sections, change weather, pause/settings/map, take a photo, return and resume a local save. Freeze fixed capture points for comparison. Review a rich desktop tier and a lower mobile tier together. The lower tier can lose secondary vegetation/particles/reflection cadence, but not Buttercup panels, road readability or mission-critical objects.

Only after that bar is approved should D05 extend it across hometown districts. D06 applies an equally coherent standard to Blackwater chapter/activity routes. D07 unifies lighting/weather. Avoid spending all art effort on a beautiful garage while the road immediately outside remains unfinished.

### Player experience and retained content — finish, do not inflate scope

G01 inventories all real entry points and their state transitions. G02/G03 finish four chapters, Harbor Run, pursuit, arena and town events. G04 finishes all three passenger stories and six Echo anchors. G05 finishes workshop/memory/ghost/replay lifecycle. G06 proves full completion from fresh and upgraded saves.

F01–F04 finish sound design, provenance, engine/load/surface layers, ambience, mix and audio lifecycle. Procedural audio can be good; licensed recordings are an option, not an excuse to add costs or use unlicensed sound. Exact-car authenticity waits for confirmed engine/transmission references.

H02–H05 finish ordinary menus, first run, controller/touch customization, accessibility and the tribute website. Keep diagnostics available but off the normal player path. B07 turns capture/report functionality into a reliable Photo Mode with correct world/version captions. Preserve the full-width desktop layout, bounded navigation and mobile containment; never “fix” layout tests simply by hiding overflowing content.

### Reliability, support and RC acceptance — tested throughout, closed before GA

I01–I05 preserve and test existing save/restore, multi-tab ownership, load recovery, complete-shell caching, safe activation, rollback and privacy. Do not reset user data to fix caching. Pin host behavior in local/authorized preview tests: file MIME, redirects, stale caches, subdirectory scope and missing assets returning HTML all matter.

J01 ensures every relevant suite is actually called by the aggregate gate. J02 locks required support tiers and proposed budgets early. J03 executes real hardware/input/soak tests once the candidate is coherent. J04 obtains fresh-player and owner acceptance. J05 burns down blocking defects and J06 freezes RC1; RC2/RC3 follow as necessary. Every blocking change after freeze requires rerunning relevant gates on the new exact bytes.

K01 produces the approved GA six-artifact package. K02 is separate: GitHub release/tag publication, production deployment and each storefront submission require their own explicit authorization. A ready local GA package does not require a cloud backend, storefront certification or production deployment.

## 5. Suggested pass labels, without a false deadline

| Suggested package window | Scope | Work-order emphasis |
|---|---|---|
| Pass 38 / Build 047 | Authoritative source, tests and reproducible packaging | A01–A04 |
| Following corrective packages | Cadence, controls, independent renderer oracle, collisions | B01–B06, H01, D01–D02 |
| Hero/vertical-slice packages | Owner-correct Buttercup, driving feel and one finished route | C, E, D03–D04 |
| World/presentation packages | Both worlds, lighting/weather, audio, player UX | D05–D07, F, H, B07 |
| Content/reliability packages | Every retained mode, save/offline/updates and fault handling | G, I |
| Qualification packages | Device matrix, external playtests, defects and RC freeze | J |
| GA package after acceptance | Version 1.0.0, six artifacts, provenance and rollback | K01 |

Recheck the latest package before assigning any future pass/build number. A revision counter is useful bookkeeping, not a quality gate. Remove automated assumptions such as `remainingPasses: 0` meaning GA is ready.

## 6. Proposed support and performance acceptance policy

The supplied compatibility matrix names Desktop Chromium as primary, Android Chrome landscape touch, and Firefox/Safari as best effort. Start there; do not silently expand “required GA support” to every browser/OS/device ever made. Justin must approve the exact supported matrix and hardware floor. Test an integrated-GPU desktop and a discrete-GPU desktop when both are advertised, and representative minimum/midrange Android hardware. Add Safari/iOS/macOS/Linux/Firefox to required support only with actual test resources and an explicit scope decision.

Proposed targets—not achieved results: a named recommended desktop profile at 60 **presented** frames/second and a named mobile floor at 30. Record average, p95/p99 presented intervals, long-frame count, resolution/tier changes and input latency observations on reproducible scenes. A reasonable starter acceptance envelope for calibration is average presentation rate at least 95% of the approved target, p95 interval no more than 1.25 times its period, p99 no more than twice the period, with every >100ms steady-driving hitch examined. Hardware measurements may justify an explicitly approved revision; do not move thresholds silently to pass a failing build.

Use 30-minute mixed-weather sessions on each required profile and a two-hour desktop soak, plus cold/warm launch and interruption tests. These durations and envelopes are proposed engineering criteria, not physical-device evidence. Separately report loading stalls, user-paused time, shader compilation and intentional menu caps rather than mixing them into a flattering overall average. Test quality transitions and recovery under sustained pressure. GPU/temperature/power/memory estimates must be labeled; browser heuristics cannot certify physical thermal or battery performance.

## 7. Artifact and evidence contract for every real implementation release

Produce a full website ZIP, standalone ZIP, verification JSON, test/evidence ZIP, SHA256SUMS and README. Include source input commit/hash, toolchain/browser/backend identity, asset hashes, changed files, actual commands/exit status, findings, known limitations and next task IDs. Verify website/play, standalone source and both standalone ZIP copies match. Do not count inherited evidence as new evidence.

A no-runtime-change planning/audit session, such as this one, must not invent a new pass or claim new playable ZIPs. It can ship handoff documents and unchanged baselines, clearly labeled. A real implementation session must improve actual runtime/source—not only a manifest, badge, marketing page or diagnostic overlay—and preserve the previous package as rollback.

## 8. Operating protocol for a fresh 5.5/5.6 session

Read the prompt and state, verify inputs, inspect the current task’s actual source, and choose the earliest dependency-ready high-priority ticket. Use one coherent change per checkpoint. A large work order can become A/B/C subtickets in the status file while retaining its parent acceptance gate. Do not edit the entire 714KB monolith in parallel; use a single runtime writer until A05 establishes real module ownership. Art/data/test work can proceed separately only when file ownership and dependency assumptions do not collide.

The implementation session must reproduce the issue or establish a characterization test, change production code/assets, run affected tests, then run the aggregate gate available at that stage. A reviewer session should inspect the actual diff and attempt negative cases; the same session writing “reviewed” is not independent visual or owner acceptance. If no browser/asset/hardware is available, record the exact blocker, finish independent work and leave the gated status incomplete. Never fill a missing test result with an estimate.

At every stop, update `GA_STATUS.json`, defect records and `CONTINUATION-STATE.md` with exact artifact names/hashes, source branch/commit, changed files, tests passed/failed/blocked, owner decisions, next ready task and rollback. The next model should be able to continue from the pack and these files alone. Do not rely on “as discussed in the last chat.”

## 9. Human/asset gates that model iteration cannot honestly substitute for

Code generation can implement renderers, pipelines, geometry processing, tests, packaging, sound synthesis and many art improvements. It does not by itself establish that the car matches Justin’s real Buttercup, that an absent photograph or exact engine recording exists, that a phone passes a 30-minute drive, or that a release is owner-approved. Keep those requirements explicit without blocking unrelated engineering work.

Required human/source inputs are narrow: confirmed car/reference/engine details; permissions and permitted source assets for final world/car/audio work; owner-approved visual/driving/narrative targets; named test devices/testers; fresh-player usability feedback; explicit RC/GA approval. No paid assets or legal/storefront certifications are automatically required by this roadmap. Unresolved asset rights must be resolved or the asset replaced with a permitted alternative, not hidden under a “free game” label.

## 10. Final GA decision

GA is approved only when the exact candidate has: independent hero geometry and image tests; enjoyable owner-approved car/driving/world/audio presentation; all advertised content completed; no open P0/P1; approved handling of remaining minor limitations; local saves protected through supported failures/upgrades; tested offline/update/repair behavior; supported keyboard/controller/touch paths; measured required device profiles; truthful privacy/accessibility/compatibility/attribution; reproducible source-to-package output; and explicit owner approval.

The target is a **finished, coherent memorial driving game**, not the largest collection of governors or the longest release checklist. The proof is the playable release and the evidence attached to its exact bytes.
