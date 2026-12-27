# Changelog

All notable changes to this project will be documented in this file.

## [0.1.4] - 2026-12-27

- Add translations and localized plugin descriptions for 12 additional languages (Bulgarian, Czech, German, Spanish, Finnish, French, Hungarian, Italian, Dutch, Russian, Swedish, and Ukrainian), with primary-subtag locale matching.
- Clarify and polish the plugin description wording.

## [0.1.3] - 2026-12-23

- Switch the selected person highlight to a neutral border with a soft halo using the shared OAKS selection theme tokens.
- Remove the default browser focus border on mouse clicks while keeping keyboard focus outlines visible.
- Upgrade to @oaksjs/plugin 0.1.10.

## [0.1.2] - 2026-12-22

- Upgrade to @oaksjs/plugin 0.1.9 and @oaksjs/devtools 0.3.4.
- Prevent isolated roots from showing unrelated couples, preserve children when switching partners, load partner ancestry for lazy sources, improve error recovery, settings reset, accessibility, zoom bounds, and resize fitting.

## [0.1.1] - 2026-12-21

### Fixed

- Defer pointer capture until drag threshold is crossed so single-click selection and double-click re-rooting are not retargeted away from person nodes
- Toggle `.cft-selected` in place instead of replacing the SVG DOM on selection changes so double-click events fire reliably
- Set `pointer-events="none"` on decorative union lines, marriage rings, and missing-date dots, and add keyboard focus (`Enter` to re-root, `Space` to select) on person targets

## [0.1.0] - 2026-12-19

### Added

- Initial standalone OAKS v1 release ported from José Luís Cabral de Moura Borges' Contextual Family Trees (CFT)
- Includes CFT preprocessing and lifespan geometry, all 7 child survival/mortality glyphs, marriage/divorce rings, remarriage ticks, pedigree-collapse Bézier routing, interactive graphical Legend modal, couple switcher, light/dark themes, EN/PL/PT localization, and SVG/PNG/printable HTML exports
