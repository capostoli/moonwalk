#!/bin/sh
# Build and publish dist/ to the gh-pages branch, which GitHub Pages serves. The branch keeps one commit.
set -e
cd "$(dirname "$0")/.."
npm test
npm run build
touch dist/.nojekyll
export GIT_INDEX_FILE="$(git rev-parse --absolute-git-dir)/pages-index"
rm -f "$GIT_INDEX_FILE"
git --work-tree=dist add -Af .
tree=$(git write-tree)
rm -f "$GIT_INDEX_FILE"
commit=$(git commit-tree "$tree" -m "Deploy $(git rev-parse --short HEAD)")
git push -f origin "$commit:refs/heads/gh-pages"
