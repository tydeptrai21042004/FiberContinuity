# Apply Week 1 and Week 2 — v1.4.0

This patch is calculated directly against the supplied `FiberContinuity-main(8).zip` (application v1.3.0). Its file content is identical to the previously supplied main(7) baseline.

1. Create a clean branch or backup. Extract the ZIP over the repository root (including hidden `.github`).
2. Review the manifest and `git diff`. No original files are deleted; unchanged files are intentionally absent.
3. Run `npm ci --no-audit --no-fund` and `npm run verify:week2`. Optional: install Chromium and use `npm run verify:week2 -- --browser`; start isolated local Redis and add `--redis`.
4. Deploy the reviewed checkout to Vercel and run the existing **FiberContinuity CI and Spark verification** workflow. The revised workflow requires the new Week 2 job.
5. Read `docs/SPARK_WEEK1_WEEK2.md` or the consolidated Word report for the current milestone status. Refer to `docs/RELEASE_ACCEPTANCE.md` for production acceptance.

No source-code changes beyond the locally verified v1.4.0 are introduced by this documentation standardization. Local evidence remains valid for the same application fingerprint. No GitHub push, new hosted run or actual production device test is claimed.
