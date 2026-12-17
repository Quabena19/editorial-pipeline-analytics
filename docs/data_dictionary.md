# Data dictionary

Use the two [synthetic CSVs](../data/synthetic/) as templates. Store IDs as text, dates as `YYYY-MM-DD` or native Excel date cells and missing values as blanks. The simulator uses the reserved prefix `SIM-` and generic editor codes. No author, title, journal, link or affiliation is needed.

## File contract

Import one UTF-8 comma-delimited CSV or values-only XLSX per analysis, up to 5 MiB. Include one data sheet with the header in the first 15 rows. Field matching ignores punctuation, spaces and case. Common aliases include `Submission ID`, `Initial Submitted Date`, `Assigned Editor Name`, `Current Version`, `Pipeline Stage (UI Label)`, `OTR Outcome` and `OTR Outcome Date`. Duplicate mapped headers are rejected. Unmapped columns are discarded after parsing. Remove unnecessary columns before import.

The importer uses the outcome, decision or desk columns to identify history. Do not add those columns to a snapshot. Provide the cutoff in the import dialog. It is separate from the data columns. Keep IDs unique across all manuscripts within a file.

| Common field | Definition |
| --- | --- |
| `id` | Required, stable, case-sensitive manuscript key. Blank IDs are dropped and counted. |
| `submitted` | Required column for original submission date. A missing value precludes age estimation and history eligibility. |
| `editor` | Handling editor code. The snapshot uses the latest version. History groups by last recorded editor. |
| `article_type` | Category. History uses the initial revision. |

## Open snapshot

| Additional field | Definition |
| --- | --- |
| `version` | Numeric or dotted version. Include when several versions can occur. |
| `stage` | Current stage. Use the demo vocabulary for workflow order. Other labels appear after it. |
| `collection`, `approver` | Optional collection and recommendation approver codes. |
| `task`, `task_start` | Open task and date it began. Use one row per concurrent task and repeat the other values. |
| `revision_due` | Author deadline. A past due date counts for a manuscript currently with the author. |
| `last_invite` | Latest invitation date for waiting-time summaries. |
| `invitations` | Number of reviewer invitations on the latest version. |
| `reviewers_accepted`, `declined` | Invitation responses, separate from editorial decisions. |
| `reports` | Reviewer reports received on that version. |

For stage-sensitive flags, use `Author revision`, `Invitations sent` and `Awaiting reports`. Use `Resolve overdue reports` as a task to flag overdue reports. Check unfamiliar vocabulary before relying on these flags. A missing count is unknown, even when other counts are zero.

## Revision history

| Additional field | Definition |
| --- | --- |
| `revision` | Required nonnegative integer. The first revision must be 0 or 1. Supply every revision in sequence. |
| `assigned` | Initial assignment date on the initial revision. Required for assignment-time analysis. |
| `outcome` | Required column. Labels below are case-insensitive. |
| `decision_date` | Required column. Date of the recorded version outcome, including interim decisions where available. |
| `desk_rejected`, `desk_date` | Include both columns or neither. A yes flag needs its rejection date. Flags accept yes/no, y/n, true/false or 1/0. Blank flags with a desk date require review. |

`Accepted` is cause 1. `Rejected`, `Rejected after revision`, `Rejected after review`, `OTR reject` and `Cancel reject` are cause 2. Confirm that each code denotes a definitive decision in your system. An explicit desk flag uses `desk_date`. An outcome of `Desk rejected` or `Desk reject` can use `decision_date` when the desk date is absent.

Blank, `Open`, `Under review`, `Pending`, `Sent to revision` and the legacy nonterminal label `Whoops` are treated as unresolved without a definitive event. Use blank only if an empty outcome actually indicates an open record. Other labels cause exclusion. Define the treatment of withdrawals and transfers before importing.

## Formats and guardrails

Maximum 25,000 rows, 80 columns, 500,000 cells and 4,096 characters per field. XLSX supports standard numbered worksheets, inline and shared strings, stored or deflated ZIP parts and the 1900 date system. Limits are 12 worksheets, 256 ZIP entries, 12 MiB per expanded part and 24 MiB combined. Convert formulas to values. Legacy XLS, password-protected workbooks, macro-enabled files, external workbook links and the 1904 date system are outside scope. Review the import audit after converting a file.
