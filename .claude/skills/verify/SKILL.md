---
name: verify
description: Run before every commit that touches code in Harre. Builds, runs fast tests, checks bundle budgets and the current phase's Done-when.
---
1. `npm run build > /tmp/build.log 2>&1; echo $?` then `grep -nE "error|Error" /tmp/build.log | head -30` if non-zero.
2. `npm test > /tmp/test.log 2>&1; echo $?` then grep failures only.
3. If apps/web exists: `npm run size` (gzip budgets from docs/spec/architecture.md) must pass.
4. If UI changed: `npm run e2e` for the touched flow; screenshots go to qa/, tile with tools/contact_sheet.py, Read only the sheet.
5. Tick each Done-when item of the claimed phase with the command output that proves it. Never commit with a failing step; record a dead end in the phase Log instead.
