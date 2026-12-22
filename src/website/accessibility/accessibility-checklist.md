# 99½ REBORN Accessibility Checklist — Build 042

This checklist is for manual public playtests. It is not a formal WCAG audit or certification.

## Before driving

- Run `/launch-check/` and export the report.
- Confirm the current game reports `0.39.0-thermal-governor-p042`.
- Confirm the browser can write local saves.
- Confirm WebGL2 is available, or record the failure path.

## Keyboard-only path

- Reach the current game without using a mouse after launch.
- Start Free Drive.
- Pause and resume.
- Open settings and return to driving.
- Export a session or stored game if a save-protection banner is shown.

## Readability path

- Test 100%, 150%, and 200% text size.
- Confirm the pause/settings panel remains scrollable.
- Confirm recovery/export buttons are reachable in 390×844 portrait layout.
- Record any text that clips, overlaps, or becomes unreadable.

## Touch path

- Test landscape touch controls.
- Confirm the drive stick releases to neutral.
- Confirm portrait rotation pauses driving and does not hide paused menus.
- Record device, browser, viewport, and whether fullscreen was active.

## Report template

Use `/feedback/` and include:

- Area: Accessibility / input / readability / motion / graphics.
- Steps to reproduce.
- Expected result.
- Actual result.
- Launch Check report if available.
- Screenshot/video if manually chosen by the tester.
