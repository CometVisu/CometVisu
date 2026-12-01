#!/bin/bash
set -e

REPO_SLUG="CometVisu/CometVisu"
REMOTE_NAME="origin"

if [[ "$GITHUB_EVENT_NAME" != "push" && "$GITHUB_EVENT_NAME" != "workflow_dispatch" ]] ||
   [[ "$GITHUB_REF" != "refs/heads/develop" && "$GITHUB_REF" != "refs/heads/master" &&
      "$GITHUB_REF" != "refs/heads/ci-test" && ! "$GITHUB_REF" =~ ^refs/heads/release-[0-9.]+$ ]]; then
    echo "Skipping screenshot generation; ${GITHUB_EVENT_NAME} on ${GITHUB_REF}"
    exit 0
fi

if [[ "$GITHUB_REPOSITORY" != "$REPO_SLUG" && "$GITHUB_REF" != "refs/heads/ci-test" ]]; then
    echo "Not in main repository; skipping screenshot generation"
    exit 0
fi

SOURCE_BRANCH_NAME="${GITHUB_REF#refs/heads/}"
SHA=$(git rev-parse --verify HEAD)

# Sphinx extracts the widget examples needed by the screenshot generator.
./cv doc --doc-type manual -f -l de
./cv doc --doc-type manual -f -l en
grunt screenshots-pw --subDir=manual --target=source
grunt screenshots-pw --source=doc/manual/_screenshots/ --target=source

if [[ "$GITHUB_REF" == "refs/heads/ci-test" ]]; then
    echo "Stopping CI test before commit and push"
    exit 0
fi

paths=(':(glob)doc/**/*.png' ':(glob)doc/**/*.webp' ':(glob)doc/**/shot-index.json')
git add --all -- "${paths[@]}"
if git diff --cached --quiet -- "${paths[@]}"; then
    echo "No screenshot changes to commit"
    exit 0
fi

git config --local user.name "$COMMIT_AUTHOR_NAME"
git config --local user.email "$COMMIT_AUTHOR_EMAIL"
git commit -q -m "[skip ci] Add generated files: ${SHA}" -- "${paths[@]}"
git remote set-url "$REMOTE_NAME" "git@github.com:${GITHUB_REPOSITORY}.git"
git push "$REMOTE_NAME" "HEAD:${SOURCE_BRANCH_NAME}"
