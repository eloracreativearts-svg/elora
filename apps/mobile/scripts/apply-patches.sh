#!/bin/sh
# Applies every patches/*.patch to node_modules after `npm install` / `npm ci`.
# The patches are in patch-package format (paths start with a/node_modules/...), so plain `patch -p1` applies them.
# Safe to run more than once: a patch that is already applied is skipped.
set -e
cd "$(dirname "$0")/.."
for p in patches/*.patch; do
  [ -f "$p" ] || continue
  if patch -p1 -R --dry-run -s -f < "$p" >/dev/null 2>&1; then
    echo "[patches] already applied: $p"
  elif patch -p1 --dry-run -s -f < "$p" >/dev/null 2>&1; then
    patch -p1 -s -f < "$p" && echo "[patches] applied: $p"
  else
    echo "[patches] could not apply $p (is the package version in package-lock.json still the one in the patch name?)" >&2
    exit 1
  fi
done
