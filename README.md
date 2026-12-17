# Editorial Pipeline Intelligence

Browser-based analytics for manuscript queues, peer review and time to editorial decisions. **All examples, screenshots and reported results are synthetic.**

An open queue can show where manuscripts are waiting today. Estimating the probability of acceptance by day 180 requires a cohort that includes completed submissions. This project keeps those questions separate and lets users inspect the records behind each result.

![Synthetic pipeline overview with stage counts and manuscript age](screenshots/overview.png)

## Run locally

Use Node.js 22 or newer. No runtime packages or API keys are required.

```sh
node scripts/serve.js
```

Open [the local app](http://127.0.0.1:8080/). To choose a different port, run `node scripts/serve.js 8090`. For a single offline file, run `node scripts/offline.js` and open `dist/Editorial-Pipeline-Intelligence.html`. The modular entry point requires an HTTP server.

## Explore the synthetic cohort

1. In **Overview**, choose a stage or editor. Select a bar, count or heatmap cell to inspect, search and export the contributing manuscripts.
2. In **Aging**, **Workload**, **Peer review** and **Bottlenecks**, compare task ages, outstanding work and pooled reviewer responses.
3. In **Custom queries**, try `age >= 6 by stage` or `reports < 2 and invitations > 0 by article type`. Local rules apply to the selected snapshot.
4. In **Decision times**, inspect the risk set at day 180. Switch the time origin to editor assignment and toggle exclusions for same-day desk decisions.

![Synthetic cumulative incidence of acceptance and rejection with numbers at risk](screenshots/decisions.png)

## Input and methods

| Input | Minimum headers | Unit and use |
| --- | --- | --- |
| [Open snapshot](data/synthetic/snapshot.csv) | `id,submitted` | Latest version per open manuscript. Add stage, editor, task dates and reviewer counts for operational views. |
| [Decision history](data/synthetic/history.csv) | `id,revision,submitted,outcome,decision_date` | All revisions of eligible submissions, including open cases. Add assignment and desk fields when applicable. |

Use **Import data** to select a UTF-8 CSV or values-only XLSX and supply the observation cutoff. The first import clears both demo tables. Later imports replace the matching table. **Reset demo** clears the imports.

The history view uses the **Aalen–Johansen estimator**. Desk and other rejections compete with acceptance. Open submissions are right censored at the supplied cutoff. The snapshot cannot recover prior stage durations. See the [data dictionary](docs/data_dictionary.md) and [methods](docs/methodology.md).

## Reproduce and validate

```sh
node scripts/generate.js
node --test tests/*.test.js
```

Seed `74031` and cutoff `2025-12-31` reproduce both CSVs. Of 640 simulated submissions, the 161 open manuscripts match the censored IDs in the history. An optional unsigned integer argument changes the seed and overwrites the CSVs. Rerun without an argument to restore the default fixtures. The built-in demo always uses the default seed.

Native JavaScript modules separate ingestion, analysis, queries and rendering. See the [architecture](docs/architecture.md), [validation report and R comparison](docs/validation.md) and [GitHub Pages instructions](docs/publication.md).

## Privacy and limitations

File parsing and analysis run in browser memory. The application has no remote parser, analytics tracker, AI service or data backend. Export creates a separate copy. Keep real extracts outside the repository and use an approved environment for sensitive work. Browser extensions and the source of hosted code remain part of the trust boundary.

Results are descriptive. Missingness, selective assignment, incomplete follow-up and sparse risk sets can affect interpretation. The app does not estimate confidence intervals or case-mix adjusted effects. Synthetic results provide no evidence of real editorial performance.

No project license has been assigned.
