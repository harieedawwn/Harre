#!/usr/bin/env bash
# ci-fail.sh       wait for the deploy run of the current HEAD and print only the tail of failed logs
# ci-fail.sh e2e   the last finished night run of the browser tests: what fell twice, what fell once (waits for nothing)
set -euo pipefail
# REST-only gh calls: the cloud GitHub proxy answers GraphQL (gh pr, gh issue) with 403.
if [ "${1:-}" = e2e ]; then
  read -r ID SHA WHEN END < <(gh api "repos/{owner}/{repo}/actions/workflows/e2e.yml/runs?branch=main&status=completed&per_page=20" --jq '[.workflow_runs[] | select(.conclusion == "success" or .conclusion == "failure")][0] // empty | "\(.id) \(.head_sha[:7]) \(.created_at) \(.conclusion)"') || { echo "no finished night run yet"; exit 1; }
  echo "night run $ID of $SHA, $WHEN: $END"
  for job in $(gh api "repos/{owner}/{repo}/actions/runs/$ID/jobs" --jq '.jobs[] | select(.name | startswith("e2e")) | .id'); do
    # the lines the Summary step printed, without their time stamps
    gh api --allow-escape-sequences "repos/{owner}/{repo}/actions/jobs/$job/logs" | sed -E 's/^[^ ]+ //' | tr -d '\r' | sed -n '/^### /,$p' | grep -E '^(### |\*\*|- )' || echo "job $job: no summary"
  done
  [ "$END" = success ]; exit
fi
SHA=$(git rev-parse HEAD)
RUN_ID=$(gh run list --workflow deploy.yml --commit "$SHA" --limit 1 --json databaseId --jq '.[0].databaseId')
[ -z "$RUN_ID" ] && { echo "No workflow run found for $SHA"; exit 1; }
if gh run watch "$RUN_ID" --compact --exit-status; then
  echo "CI PASSED (run $RUN_ID)"
  exit 0
fi
echo "=== CI FAILED (run $RUN_ID) — last 150 lines ==="
gh run view "$RUN_ID" --log-failed | cut -f2- | tail -n 150
