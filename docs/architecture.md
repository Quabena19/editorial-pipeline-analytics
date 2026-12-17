# Architecture

The same source modules power GitHub Pages and the local server. Once loaded, the app requires no application network calls. An optional packaging script creates a portable HTML copy for offline review.

| Component | Responsibility |
| --- | --- |
| `index.html` and `src/app.js` | Static shell, current view, two in-memory stores, import controls and reset. |
| `src/data/` | CSV quoting and safe export, bounded XLSX parsing, header mapping, normalized rows, UTC dates and deterministic simulation. |
| `src/analytics/snapshot.js` | Version selection, concurrent tasks, quality flags, descriptive measures and screening rules. |
| `src/analytics/history.js` | Cohort eligibility, competing endpoints, tied events, risk sets and step probabilities. |
| `src/query/rules.js` | Parse recognized conditions into comparisons and grouped filters. Unsupported clauses fail explicitly. |
| `src/visualization/` | DOM controls, native SVG, charts, matrices, record drill-down and CSV export. |
| `scripts/` | Generate examples, serve an allowlist of local assets or produce a standalone file. |
| `tests/` | Node tests, in-memory workbook fixtures, browser scenarios and a separate R calculation. |

## Data flow

1. The demo uses a fixed unsigned 32-bit linear congruential generator. It simulates submissions, assignments, revisions and decisions, then emits open records at the fixed cutoff. Simulation probabilities are illustrative and independent of empirical observations.
2. For imports, the browser reads a selected file, validates its schema, projects recognized fields and groups normalized records by ID. The file name is used only for the extension. The first successful import removes both examples. Further imports replace the matching input.
3. Snapshot views compute one selected version per ID. The history view computes one endpoint per ID, then applies its own subgroups. Filters never turn a snapshot into a retrospective cohort.
4. The UI renders values as text. Selected IDs can be inspected and exported. Reloading returns to the simulation.

## Security boundaries

The [content security policy](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/connect-src) sets `connect-src 'none'`. The hosted build loads scripts and styles from its own origin. The offline build pins the inline script and stylesheet by hash. There are no remote fonts, spreadsheet scripts, API tokens, trackers, persistent application stores or AI calls. No workbook formulas are evaluated. XML parts are decoded off the live page. Downloads use local blobs and prefix formula-like cells with an apostrophe.

Use trusted code and a clean browser profile. Local files, hosts, extensions, screen sharing, browser features and downloaded CSVs have their own risks. Resource bounds reduce accidental overload but do not certify hostile spreadsheets as safe. The app does not enforce authorization, data retention or de-identification. Keep sensitive files outside the project, including ignored paths.

The offline packager supports the project's single-line named imports and named declarations only. For changes to module syntax, update it and run the two browser modes. The default website uses native modules without this packaging step.
