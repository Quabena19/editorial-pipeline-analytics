# Statistical methods

The snapshot and revision history have independent filters and observation dates. A manuscript ID is the unit of analysis in both. No fields are imputed by linking one input to the other.

## Current pipeline

Supply open manuscripts only. Normalize the declared fields, discard blank IDs and remove repeated normalized rows. Group by exact trimmed ID, preserving case. Compare version components numerically, so 1.10 follows 1.9. If all versions are missing, treat the group as one version. Exclude mixed missing and observed versions or malformed versions.

Keep the highest version. When its rows agree apart from tasks, retain distinct open task labels and the earliest valid task start. When fields conflict, keep values from the most recently started task row, using input order for ties, retain distinct task labels and flag the conflict. Review the flagged rows before interpretation. Concurrent tasks can contribute to multiple task groups. Task filters still use manuscript-level task age.

- **Age** equals completed calendar months from submission plus the proportion of the interval to the next monthly anniversary. Anniversaries are anchored at submission and clamped at month end. Bands use left-closed cut points of 3, 6, 7, 9 and 12 months. The phrase “older than 7 months” uses at least seven completed months. Use `age > 7` for a strict comparison.
- **Current task age** uses UTC calendar days from the open task's start to the snapshot date. Ignore invalid and out-of-window starts. Missing submission dates preclude submission age but may still allow task age. Exclude future submissions. Calculate medians and linearly interpolated quartiles over observed values, with zero-based quantile position `(n − 1)q`.
- **Workload** counts one record per selected manuscript. Age percentages use known submission dates. Stage shares use all selected manuscripts, including unknown stage. Mark missing editors as unassigned. Selection is OR within a field and AND across fields. Age upper limits are exclusive. Other range limits are inclusive.
- **Reviewer counts** describe the latest version. Require four nonnegative integers, with acceptances plus declines no greater than invitations and reports no greater than acceptances. Pooled acceptance is total acceptances divided by total invitations. Completion is reports divided by acceptances. Invitations minus acceptances and declines cannot distinguish expired invitations from pending replies. Manuscript progress uses complete records with at least one invitation. Zero denominators display a dash.
- **Observed flags** include a revision deadline before the reference date while with authors or an explicit overdue reviewer report task. Count each manuscript once in the union. No reviewer deadline is inferred.
- **Potential bottlenecks** require at least five manuscripts in a stage. Flag a task median at least 1.5 times the positive overall task median, or a six-month backlog share at least 1.5 times the overall share with three or more dated older manuscripts. Use known dates in the filtered snapshot. These screening rules can be unstable when date coverage is sparse.

A snapshot samples manuscripts still open at the observation date and can overrepresent slow cases. Changing the reference date recalculates ages and flags. Recovering historical stage durations would require dated entries, exits and repeated stage visits.

## Time to an editorial decision

### Cohort, origin and endpoints

Include an inception cohort with completed and open records. Selection on final disposition changes the estimand. Use a common administrative cutoff through which decisions are reliably captured. Specify it independently of the last observed event.

1. Collapse identical mapped rows, sort versions numerically and take submission, initial assignment and article type from the first revision. Use the last recorded editor for descriptive grouping and flag changes. Later assignment can reflect post-baseline selection, including information recorded after an earlier analytical cutoff. Avoid causal editor comparisons.
2. The default clock starts at initial submission. The alternative starts at the initial revision's editor assignment. Both require a valid submission date. Assignment analyses additionally require a recorded initial assignment. This changes the eligible population and the estimand.
3. Code 1 denotes acceptance and code 2 denotes rejection, including desk rejection. The [dictionary](data_dictionary.md) lists labels. Repeated desk flags across revisions use the earliest dated desk rejection. A non-desk rejection label alone cannot establish that external review occurred.
4. Code 0 denotes right censoring. Manuscripts still open, under review or sent to revision without a terminal decision contribute time through cutoff. A decision after cutoff contributes as censored at cutoff. Decisions on cutoff count. A terminal outcome with a missing or invalid event date is an exclusion.
5. Follow-up is endpoint or censor date minus origin in calendar days. Day-zero events count. The assignment analysis defaults to excluding desk rejections on the initial revision dated on the assignment day. The checkbox includes them for sensitivity analysis. Submission-time estimates retain valid same-day events.

### Exclusions and denominators

The row audit counts blank IDs, normalized duplicates and invalid numeric or date fields. Each excluded ID receives one reason. Examples include an absent initial revision, conflicting records at one revision, inconsistent submission dates, missing required origin, an origin after cutoff, assignment before submission, an unknown outcome, an ambiguous desk flag or date, incompatible terminal decisions, activity after a terminal decision, nonmonotone revision dates and negative time. Exclude non-desk decisions before a known assignment.

The eligible denominator is unique IDs minus manuscript exclusions. Apply history-specific filters to obtain the analytical denominator. Editor volume bands of 1–10, 11–15 and 16+ use eligible manuscripts before subgroup filtering. Unassigned manuscripts contribute to the overall cohort and have no volume band. The audit precedes subgroup filtering. Report observed outcome counts separately from cumulative incidence.

### Aalen–Johansen estimator

Let $Y_j$ count manuscripts with follow-up at least $t_j$, immediately before a distinct follow-up day. Let $d_{1j}$, $d_{2j}$ and $c_j$ count acceptances, rejections and censorings that day. Everyone enters at duration zero. Initially $S=1$ and $F_1=F_2=0$. For $k$ equal to 1 or 2,

$$
F_k(t_j) = F_k(t_j^-) + S(t_j^-) \frac{d_{kj}}{Y_j}
$$

$$
S(t_j) = S(t_j^-) \left(1-\frac{d_{1j}+d_{2j}}{Y_j}\right).
$$

Compute both increments using the same pre-event survival. Remove events and censors after that update. Same-day censorings contribute to that day's risk set. At every step $S+F_1+F_2=1$ within floating-point tolerance. Hiding a curve does not alter competing-event treatment.

Report right-continuous probabilities through days 90, 180, 270 and 365 alongside pre-day risk sets. Omit horizons beyond observed follow-up. Flag fewer than 10 at risk as sparse. The count at risk immediately before day 180 is not the denominator for the cumulative probability through day 180.

Assumptions include a well-defined cohort, mutually exclusive absorbing outcomes, adequate event ascertainment and independent censoring within the analyzed group. Staggered entry and changes in operations can challenge this assumption. Delayed entry, interval censoring, confidence intervals and case-mix adjustment are outside the current model. Transferred or reopened cases need a prespecified analysis plan.

### Methodological decisions in this edition

| Decision | Rationale |
| --- | --- |
| Require a supplied cutoff and censor subsequent decisions | Prevent future outcomes from contributing and avoid selecting follow-up by filename or observed events. |
| Exclude unclassifiable endpoints and contradictory timelines | Treating an undated decision as open can bias incidence. Report the losses. |
| Retain missing counts and use analysis-specific denominators | Zero-filling missing reviewer counts can distort rates. Complete-case estimates may still be selected. |
| Require ISO text dates or Excel dates | Ambiguous date formats can change elapsed time and eligibility. |
| Suppress estimates past final follow-up | Flat extensions could imply observations where none remain. |

The two-cause update follows the competing-risk special case of the [survival package's computational methods](https://cran.r-project.org/web/packages/survival/vignettes/methods.pdf). The [multistate tutorial](https://cran.r-project.org/web/packages/survivalVignettes/vignettes/tutorial.html) demonstrates factor-coded competing outcomes in R.
