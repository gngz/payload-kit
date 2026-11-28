## Summary

<!-- Describe what changed and why. -->

## Related issue

<!-- Closes #123 -->

## Checklist

- [ ] Commits follow Conventional Commits (`<type>(<scope>): <description>`)
- [ ] Added a changeset (`pnpm changeset`) for any user-facing package change
- [ ] Updated EN and PT-PT docs in `apps/website` and the package `README.md` if public APIs or behavior changed
- [ ] Passed `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, and `pnpm check:pkg`
- [ ] Passed `pnpm --filter @payload-kit/website typecheck` and `pnpm docs:build` (if `apps/website` changed)
