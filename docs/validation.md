# Validation report

Verified 17 December 2026 on Windows with Node.js 24.24.0, Chrome 158.0.8127.108, Playwright 1.62.1, R 4.6.1 and survival 3.8-6. All data and results below are synthetic.

## Reconciliation

| Check | Result |
| --- | --- |
| Snapshot rows | 197 input − 22 duplicates − 12 older versions − 2 extra concurrent task rows = 161 unique IDs |
| Submission dates | 157 observed and 4 missing. Of 157 dated manuscripts, 19 were at least six months old (12.1%). |
| Reviewer totals | 156 complete records, 132 with invitations. 932 invitations = 295 accepted + 316 declined + 321 without a recorded response. 181 reports. |
| Revision history | 1,027 rows − 12 duplicates = 1,015 distinct revision rows for 640 manuscripts |
| Submission origin | 219 accepted + 260 rejected (93 desk) + 161 right censored = 640 eligible |
| Linkage | The set of 161 censored IDs equals the set of snapshot IDs. |
| Assignment origin | 624 eligible with 16 missing assignments excluded. Excluding 38 same-day initial desk decisions leaves 586. |

### Submission-time estimates

| Day | At risk just before day | Acceptance | Rejection |
| --- | ---: | ---: | ---: |
| 90 | 407 | 5.7% | 18.9% |
| 180 | 113 | 34.0% | 39.7% |
| 270 | 42 | 42.3% | 46.5% |
| 365 | 7 | 47.7% | 49.8% |

Only seven manuscripts remain at risk at day 365. The last estimates are sensitive to individual observations. These examples validate calculations and have no operational interpretation outside the simulation.

## Independent statistical checks

`tests/reference.R` reads the synthetic CSV independently, constructs one event per manuscript, and fits `survival::survfit` with a factor outcome. The comparator asserts equal time grids, equal risk sets and a maximum absolute difference below $10^{-12}$ for all three state probabilities at every step.

| Clock | N | Steps | Maximum absolute difference |
| --- | ---: | ---: | ---: |
| Initial submission | 640 | 237 | 3.33 × 10⁻¹⁶ |
| Initial assignment, same-day desk decisions included | 624 | 240 | 3.33 × 10⁻¹⁶ |
| Initial assignment, same-day desk decisions excluded | 586 | 239 | 5.55 × 10⁻¹⁶ |

All 716 step comparisons passed. The R reconstruction targets the default clean synthetic history. The separate Node suite tests malformed cases, ties, all-censored cohorts and empty inputs. In the six-record hand calculation, one early censor leaves five at risk at day 2. One acceptance, one rejection and one censor then leave two at risk. Another acceptance on day 3 gives $F_1=0.2+0.6/2=0.5$ and $F_2=0.2$.

## Automated checks

**19 Node tests passed.** They exercise parsing, field validation, date arithmetic and missingness, normalized duplicates, concurrent tasks, conflicts, filters, query grammar, pooled counts, screening rules, event ordering, endpoint and cutoff rules, known probabilities and byte-for-byte regeneration.

**Chrome browser tests passed** in both project-subpath and standalone file modes. They cover all seven views, 1440-pixel desktop and 390-pixel phone layouts, drill-down, pagination, CSV export, inert markup, source separation, interactive curves, invalid imports, XLSX shared strings and serial dates, and rejection of formula cells, multiple data sheets, external workbook parts, XML document types and 1904 dates. An additional conversion with openpyxl 3.1.5 and native Excel date cells reproduced both CSVs' four headline values per input.

The browser test intercepts requests and fails on unexpected routes. The observed application requested only its static files during loading and made zero post-load requests during tested interactions. No WebSockets or browser errors were observed. Local storage, session storage, cookies and IndexedDB were empty after reset. These observations supplement source and policy inspection. They cannot guarantee the behavior of modified copies, extensions or hosting providers.

## Reproduce from the repository root

```sh
node scripts/generate.js
node --test tests/*.test.js
Rscript --vanilla tests/reference.R
```

The independent check requires R with the survival package and Node on PATH. Only the browser suite needs Playwright. Use an installed Playwright 1.x with Chromium, or install it locally for testing. The app itself requires no package installation.

```sh
npm install --no-save --package-lock=false playwright
npx playwright install chromium
node tests/browser.cjs
node scripts/offline.js
node tests/browser.cjs --offline
```

Set `CHROME_PATH` to an installed Chrome executable to use that browser instead. The tested environment supplied Playwright and Chrome directly. Run `node tests/browser.cjs --screenshots` to refresh the two synthetic captures. Rendering may vary by browser, fonts and OS.

## Scope

Chrome is the verified browser. A separate Edge launch exited before the page loaded. Firefox and Safari were not tested. Phone checks used viewport emulation. No live deployment, external penetration test, accessibility certification or evaluation of real editorial outcomes was performed.
