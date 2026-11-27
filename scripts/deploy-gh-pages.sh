#!/usr/bin/env bash
# Build and publish dist/ to the gh-pages branch (GitHub Pages "deploy from branch").
# Used until the Actions workflow in ci/github-pages-workflow.yml is enabled
# (pushing workflow files needs a token with the `workflow` scope).
set -euo pipefail
cd "$(dirname "$0")/.."
npm test
npm run build
touch dist/.nojekyll
SHA=$(git rev-parse --short HEAD)
TMP=$(mktemp -d)
cp -r dist/. "$TMP/"
cd "$TMP"
git init -q -b gh-pages
git add -A
git -c user.name="bfinley-hub" -c user.email="279582206+bfinley-hub@users.noreply.github.com" commit -qm "Deploy ${SHA}"
git push -f "$(cd - >/dev/null; git remote get-url origin)" gh-pages
echo "deployed ${SHA}"
