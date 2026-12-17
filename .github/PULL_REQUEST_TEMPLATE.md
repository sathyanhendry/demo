# Pull Request

> **Title requirement:** Start the PR title with `[SPEC-n]` or `[BUG-n]` (for example, `[SPEC-1] Add checkout refund endpoint` or `[BUG-5] Fix empty auth header`).

## Summary

- Spec or Bug: `SPEC-` / `BUG-`
- Branch: `spec-<n>-<slug>` or `bug-<n>-<slug>`

## Verification Checklist

- [ ] All test cases for this spec are implemented and named with their TC keys.
- [ ] If this fixes a bug, its repro test case passes.
- [ ] Automated tests start with their test case key (for example, `TC-3-2 rejects wrong password` or `test_tc3_2_rejects_wrong_password`; `SPEC-n AC-m` stays as fallback)
- [ ] `sdlc audit` passes locally
