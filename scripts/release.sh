#!/usr/bin/env bash
# Publishes the current main branch on GitHub as a new version, not the local working copy.
# Needs the GitHub CLI and permission to publish. npm run release [-- patch|minor|major], minor if nothing is said.
set -euo pipefail
cd "$(dirname "$0")/.."

step=${1:-minor}
case "$step" in patch|minor|major) ;; *) echo "Usage: npm run release -- [patch|minor|major]" >&2; exit 2 ;; esac
git fetch -q origin main
if [ -n "$(git status --porcelain)" ] || [ "$(git rev-parse HEAD)" != "$(git rev-parse origin/main)" ]; then
  echo "Note: your working copy differs from origin/main. Only origin/main ($(git rev-parse --short origin/main)) gets published."
fi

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
