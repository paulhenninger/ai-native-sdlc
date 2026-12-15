---
description: Stage 4 · Test. Fix a bug test-first; the failing test is locked before the fix.
argument-hint: [the bug, as reported]
---
Bug: $ARGUMENTS

1. Reproduce it as a test in `test/`. Run it and confirm it fails **for the reason we expect**.
   Show me the failure.
2. Make sure the test file is listed in the active plan.md (create a small plan if the change has
   none), then commit the failing test on its own.
3. Run `npm run fix-mode -- on "<the test name>"`. From now on a hook blocks edits to test files.
4. Make the test pass by changing the code only. Do not edit, skip or loosen the test.
5. Run `npm run verify` and paste the output.
6. Run `npm run fix-mode -- off`, add the one-line lesson to `lessons/` if this bug could recur,
   and commit.

If the test itself turns out to be wrong, stop and tell me instead of working around the hook.
