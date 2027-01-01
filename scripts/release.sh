#!/usr/bin/env bash
# Publishes the current main branch on GitHub as a new version, not the local working copy.
# While its tests are still running on GitHub this waits for them, here and not on one of the few machines there.
# Needs the GitHub CLI and permission to publish. npm run release [-- patch|minor|major], minor if nothing is said.
set -euo pipefail
cd "$(dirname "$0")/.."

step=${1:-minor}
case "$step" in patch|minor|major) ;; *) echo "Usage: npm run release -- [patch|minor|major]" >&2; exit 2 ;; esac
git fetch -q origin main
if [ -n "$(git status --porcelain)" ] || [ "$(git rev-parse HEAD)" != "$(git rev-parse origin/main)" ]; then
  echo "Note: your working copy differs from origin/main. Only origin/main ($(git rev-parse --short origin/main)) gets published."
fi

# GitHub releases whatever is main when it starts, so the newest commit counts if somebody merges meanwhile
said= none=
while true; do
  commit=$(git rev-parse origin/main) state=
  # Once it waits, a moment without a connection does not end it
  if runs=$(gh api "repos/{owner}/{repo}/actions/workflows/test.yml/runs?head_sha=$commit&branch=main&per_page=20" --jq '.workflow_runs[] | "\(.status) \(.conclusion // "-") \(.html_url)"'); then
    read -r state run <<< "$(node scripts/tested.mjs <<< "$runs")"
  elif [ -z "$said" ]; then exit 1; fi
  case "$state" in
    green) break ;;
    # Right after a merge its run is not there yet. If there really is none, the release plays the tests itself.
    none) if [ "$none" = "$commit" ]; then break; fi; none=$commit ;;
    running) if [ "$said" != "$commit" ]; then echo "Waiting for the tests of ${commit:0:7}, the release starts by itself once they are green: $run"; said=$commit; fi ;;
    red)
      echo "Not released, the tests of ${commit:0:7} are not green: $run" >&2
      echo "If one has failed by chance: gh run rerun ${run##*/} --failed, and then npm run release again." >&2
      exit 1 ;;
    *) if [ -z "$said" ]; then echo "Not released, nobody knows whether ${commit:0:7} is tested" >&2; exit 1; fi ;;
  esac
  sleep 30
  git fetch -q origin main || true
done

last=$(gh run list --workflow release.yml --limit 1 --json databaseId -q '.[0].databaseId // 0')
gh workflow run release.yml --ref main -f step="$step"
for _ in $(seq 1 20); do
  run=$(gh run list --workflow release.yml --limit 1 --json databaseId -q '.[0].databaseId // 0')
  if [ "$run" != "$last" ]; then
    echo "It goes online as soon as nobody is playing online, that can take up to 5 hours. Ctrl+C only ends watching."
    exec gh run watch "$run" --exit-status --interval 30
  fi
  sleep 2
done
echo "The run did not show up. See: gh run list --workflow release.yml" >&2
exit 1
