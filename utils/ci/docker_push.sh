#!/bin/bash

set -euo pipefail

: "${GITHUB_REF:?GITHUB_REF is required}"
: "${GITHUB_REPOSITORY:?GITHUB_REPOSITORY is required}"

if [[ ! -f build/version ]]; then
  echo "build/version not found"
  exit 1
fi

VERSION_TAG=$(cat build/version)
if [[ -z "$VERSION_TAG" ]]; then
  echo "build/version is empty"
  exit 1
fi

SUB_TAG=""
TESTING=0
IS_RELEASE=0
TAG=""
BUILD_TAG_ARGS=()

if [[ $GITHUB_REF =~ ^refs/tags/(.+) ]]; then
  IS_TAG=1
  TAG=${BASH_REMATCH[1]}
  BRANCH=""
else
  IS_TAG=0
  if [[ $GITHUB_REF =~ ^refs/heads/(.+) ]]; then
    BRANCH=${BASH_REMATCH[1]}
    BRANCH=${BRANCH,,}
  else
    echo "unsupported GITHUB_REF '$GITHUB_REF'"
    exit 1
  fi
  TAG=""
fi
IMAGE_NAME=$(echo "$GITHUB_REPOSITORY" | awk '{print tolower($0)}')

if [[ $IS_TAG == 1 ]]; then
    MASTER_TAG=$TAG
    IN_DEVELOP=$(git branch -r --contains "$TAG" | grep -c develop || true)
    IN_MASTER=$(git branch -r --contains "$TAG" | grep -c master || true)
    IN_RELEASE=$(git branch -r --contains "$TAG" | grep -c release- || true)

    if [[ $IN_DEVELOP == 0 && $IN_MASTER == 0 && $IN_RELEASE == 0 ]]; then
      echo "tag '$TAG' needs to be in branch 'master', 'develop' or one of the 'release-*' branches"
      git branch -r --contains "$TAG"
      exit 1
    fi

    # check if we have a "real" release tag like "v0.12.0" with no appendix
    [[ $TAG =~ ^v[0-9]{1,2}\.[0-9]{1,3}\.[0-9]{1,3}$ ]] && IS_RELEASE=1

    if [[ $IS_RELEASE -ne 0 && $IN_DEVELOP -ne 0 ]]; then
      echo "building real release versions in the develop-branch are not supported. They must be created either in the master or one of the release-branches!"
      exit 1
    fi

    if [[ $IN_DEVELOP -ne 0 ]]; then
      MASTER_TAG=testing
      TESTING=1
    elif [[ $IN_MASTER -ne 0 ]]; then
      if [[ $IS_RELEASE -ne 1 ]]; then
        # Pre-release -> do not tag it with latest
        MASTER_TAG=$VERSION_TAG
      else
        MASTER_TAG=latest
      fi
    elif [[ $IN_RELEASE -ne 0 ]]; then
      # dont use tag at all
      TAG=""
      if [[ $IS_RELEASE == 1 ]]; then
        # disable using MASTER_TAG be setting is to the same value as the VERSION_TAG
        MASTER_TAG=$VERSION_TAG
      else
        # only use github ref tag as version (MASTER_TAG contains the git tag here)
        VERSION_TAG=$MASTER_TAG
      fi
    fi
elif [[ "$BRANCH" = "master" ]]; then
    MASTER_TAG=latest
elif [[ "$BRANCH" = "develop" ]] || [[ "$BRANCH" = "ci-test" ]]; then
    MASTER_TAG=testing
    TESTING=1
elif [[ "$BRANCH" =~ ^release-.+ ]]; then
    MASTER_TAG=$VERSION_TAG
else
  echo "unknown branch '$BRANCH' aborting docker build"
  exit 1
fi


if [[ $TESTING == 1 ]]; then
    SUB_TAG="testing-$(date +%Y%m%d)"
fi

if [[ "$BRANCH" = "ci-test" ]]; then
  echo "building docker container for ${IMAGE_NAME}:${VERSION_TAG},${MASTER_TAG},${SUB_TAG},${TAG} ..."
  echo "...skipped in ci-test branch"
  exit 0
fi

: "${DOCKER_USER:?DOCKER_USER is required}"
: "${DOCKER_PASS:?DOCKER_PASS is required}"
echo "$DOCKER_PASS" | docker login -u "$DOCKER_USER" --password-stdin

echo "building docker container for ${IMAGE_NAME}:${VERSION_TAG},${MASTER_TAG},${SUB_TAG},${TAG} ..."

BUILD_DATE=$(date --iso-8601=seconds)
VCS_REF=$(git rev-parse --short HEAD)

if [[ "$MASTER_TAG" != "$VERSION_TAG" ]]; then
  BUILD_TAG_ARGS+=(-t "$IMAGE_NAME:$MASTER_TAG")
fi

if [[ -n "$SUB_TAG" ]]; then
  BUILD_TAG_ARGS+=(-t "$IMAGE_NAME:$SUB_TAG")
fi

if [[ -n "$TAG" ]]; then
  BUILD_TAG_ARGS+=(-t "$IMAGE_NAME:$TAG")
fi
echo "TAGS: ${BUILD_TAG_ARGS[*]}"

docker buildx build -t "$IMAGE_NAME:$VERSION_TAG" \
  "${BUILD_TAG_ARGS[@]}" \
  --platform linux/amd64,linux/arm/v7,linux/arm64 \
  --build-arg BUILD_DATE="$BUILD_DATE" \
  --build-arg VCS_REF="$VCS_REF" \
  --build-arg VERSION_TAG="$VERSION_TAG" \
  --build-arg GITHUB_RUN_NUMBER \
  --build-arg GITHUB_RUN_ID \
  --push .
