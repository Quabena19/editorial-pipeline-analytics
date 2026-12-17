# Publication notes

**Repository**  `editorial-pipeline-analytics`

**Suggested description**

Browser-based editorial analytics for manuscript aging, workload, peer review and competing-risk estimates of acceptance and rejection. Includes reproducible synthetic data and an independent R validation.

**Suggested topics**

`editorial-workflow` · `research-analytics` · `peer-review` · `scientific-publishing` · `survival-analysis` · `competing-risks` · `aalen-johansen` · `data-visualization` · `synthetic-data` · `javascript` · `github-pages`

## Deployment after approval

1. Review the source, all commits, demo records and screenshots. Confirm publication rights, attribution and the intended repository visibility. Keep any private review documents outside this repository.
2. After publication approval, push the reviewed `main` branch to the intended GitHub repository. No remote or deployment token is needed for local testing.
3. In **Settings → Pages**, choose **Deploy from a branch**, select **main** and **/(root)**, then save. The root contains `index.html` and `.nojekyll`. Assets use relative paths.
4. Test the generated URL with the synthetic examples only. Add the verified URL to the README and repository website field. Recheck import behavior in the deployed origin.

See [GitHub's publishing source guide](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site) and [static site guide](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site). Files in the published branch can be public. A hosting provider may receive ordinary page requests.

## License and future work

No license is assigned. Consider the [MIT License](https://choosealicense.com/licenses/mit/) for permissive reuse with attribution after confirming the rights to release the code and examples.

Priorities for further work are testing Firefox and Safari, independent accessibility review, uncertainty intervals with verified coverage, and sensitivity analyses for missing decisions and censoring. Historical stage-duration analytics would need a separate transition log and validation plan.
