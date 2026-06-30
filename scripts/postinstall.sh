#!/bin/bash
# postinstall.sh
#
# 1. Database layer uses drizzle-orm/postgres-js (pure JS, no native binaries).
#    Prisma is no longer used.
# 2. Wire git hooks to .githooks so the secret-leak pre-commit guard is active
#    for every contributor (idempotent; safe inside non-git workdirs).
set -e

if [ -d .git ] || git rev-parse --git-dir >/dev/null 2>&1; then
  git config core.hooksPath .githooks 2>/dev/null || true
  echo "[postinstall] git hooks path set to .githooks (secret-leak guard active)."
else
  echo "[postinstall] not a git working tree — skipping hooks wiring."
fi

echo "[postinstall] Drizzle/postgres.js — no native binary setup required."
