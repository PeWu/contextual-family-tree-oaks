# Contextual Family Tree (`contextual-family-tree-oaks`)

Lifespan-scaled contextual ancestor visualization plugin for [OAKS v1](https://github.com/PeWu/oaks), ported from [jlmborges/ContextualFamilyTrees](https://github.com/jlmborges/ContextualFamilyTrees) (Borges, 2019, _Information Visualization_).

![Contextual Family Tree screenshot](assets/screenshot.png)

## Plugin Manifest

Load this plugin in any OAKS v1 shell using its versioned manifest URL:

- **v0.1.2 manifest:** https://pewu.github.io/contextual-family-tree-oaks/v0.1.2/manifest.json

## Features

- **Chronological couple boxes:** Aligns each ancestor couple on a shared time scale at their marriage line to reveal age differences, longevity, and widowhood at a glance
- **Family context glyphs:** Marriage/divorce union lines and rings, previous/subsequent marriage ticks, dotted endpoints for estimated dates, dashed boxes for missing dates, and 7 birth-order child survival/mortality glyphs
- **Pedigree collapse:** Deduplicates repeated ancestor couples and routes curved Bézier arrows across branches
- **Interactive controls & exports:** Graphical Legend modal, multi-marriage couple switcher, smooth drag-pan and wheel zoom, click to select, double-click to re-root, light/dark themes, EN/PL/PT localization, and standalone SVG, PNG, and printable HTML exports
- **Zero-egress offline bundle:** Runs inside `<iframe sandbox="allow-scripts">` with zero external network requests

## Development

```bash
pnpm install
pnpm dev          # Launch OAKS Dev Shell at http://127.0.0.1:4173/
pnpm typecheck    # Strict TypeScript check
pnpm test         # Run Vitest unit tests
pnpm build        # Bundle dist/plugin.js & emit assembled dist/manifest.json
pnpm validate     # Validate dist/manifest.json schema, SHA-256 & 3 MB size budget
```

## Releases

Pushing a version tag matching `package.json#version` (for example `v0.1.0`) triggers `.github/workflows/release.yml`, which:

1. Formats, typechecks, tests, bundles (`oaks pack --manifest-out dist/manifest.json --bundle-url ...`), and validates `dist/plugin.js` and `dist/manifest.json`.
2. Attaches a GitHub Artifact Attestation (SLSA Build Provenance) via `actions/attest-build-provenance`.
3. Publishes an immutable versioned copy of `plugin.js` and `manifest.json` to GitHub Pages (`https://pewu.github.io/contextual-family-tree-oaks/<tag>/plugin.js`).

## License

GPL-3.0-or-later — see [LICENSE](LICENSE). Ported from [jlmborges/ContextualFamilyTrees](https://github.com/jlmborges/ContextualFamilyTrees) (Copyright © 2019–2026 José Luís Cabral de Moura Borges, upstream `GPL-2.0-or-later`).

## Reading the chart

The chart shows the selected root's unions, or their parents when both are known. An isolated person has no couple chart. Repeated unions with the same partner are combined. Remote sources load both partners’ ancestors and a bounded neighborhood (up to 250 starting people); branches and child counts can be incomplete.

Click or press Space to select, double-click or press Enter to change the root. Fit resumes automatic fitting when the pane changes size.
