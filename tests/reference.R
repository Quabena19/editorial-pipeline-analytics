# Independent reconstruction for the default synthetic fixture, which has no conflicting decisions.
suppressPackageStartupMessages(library(survival))
rows <- unique(read.csv("data/synthetic/history.csv", na.strings = "", stringsAsFactors = FALSE))
rows <- rows[order(rows$id, rows$revision), ]
first <- rows[!duplicated(rows$id), ]
last <- rows[!duplicated(rows$id, fromLast = TRUE), ]
stopifnot(identical(first$id, last$id))
cutoff <- as.Date("2025-12-31")
desk <- last$desk_rejected == "Yes"
decision <- as.Date(ifelse(desk, last$desk_date, last$decision_date))
cause <- ifelse(desk | last$outcome %in% "Rejected", 2L, as.integer(last$outcome %in% "Accepted"))
cause[!is.na(decision) & decision > cutoff] <- 0L
decision[cause == 0L] <- cutoff
reference <- read.csv(text = system2("node", "tests/estimates.js", stdout = TRUE))
for (scenario in c("submission", "assignment", "assignment-exclude")) {
  clock <- if (scenario == "submission") "submitted" else "assigned"
  omit <- as.integer(scenario == "assignment-exclude")
  start <- as.Date(first[[clock]])
  keep <- !is.na(start) & start <= decision
  if (omit) keep <- keep & !(desk & last$revision == 1 & decision == start)
  time <- as.numeric(decision[keep] - start[keep])
  event <- factor(cause[keep], levels = 0:2, labels = c("censor", "accept", "reject"))
  fit <- survfit(Surv(time, event) ~ 1, se.fit = FALSE)
  js <- reference[reference$origin == clock & reference$exclude == omit, ]
  stopifnot(nrow(js) == length(fit$time), all(js$t == fit$time), all(js$n == fit$n.risk[, 1]))
  delta <- max(abs(fit$pstate - as.matrix(js[, c("s", "accepted", "rejected")])))
  stopifnot(delta < 1e-12)
  cat(sprintf("%s    N=%d    steps=%d    max absolute error=%.3g\n", scenario, sum(keep), nrow(js), delta))
}
