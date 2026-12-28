#!/usr/bin/env bash
set -euo pipefail

dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
run_tests=0
if [[ "${1:-}" == "--tests" ]]; then
  run_tests=1
  shift
fi
if [[ $# -ne 1 ]]; then
  echo "usage: $0 [--tests] <patched-upstream-checkout>" >&2
  exit 2
fi
repo="$1"

node "$dir/verify.mjs" "$repo"

if [[ $run_tests -eq 1 ]]; then
  node_major="$(node -p 'process.versions.node.split(".")[0]')"
  if (( node_major < 24 )); then
    echo "error: Node 24+ is required to run the upstream tests (found $(node -v))" >&2
    exit 2
  fi
  vitest="$repo/node_modules/.bin/vitest"
  if [[ ! -x "$vitest" ]]; then
    echo "error: $vitest not found; run 'pnpm install --frozen-lockfile' in $repo first" >&2
    exit 2
  fi
  (cd "$repo" && "$vitest" run \
    packages/bundle/base/tests/base.spec.ts \
    packages/bundle/web-app/tests/product-analytics.spec.ts \
    packages/bundle/sdk-minimal/tests/sdk-minimal.spec.ts \
    packages/llm/llm-deepseek/tests/adapter.spec.ts \
    packages/llm/llm-deepseek/tests/runtime.spec.ts \
    packages/llm/llm-deepseek/tests/loader-composition.spec.ts \
    apps/desktop/tests/installer-packaging.spec.ts \
    apps/desktop/tests/update-coordinator.spec.ts \
    apps/desktop/tests/update-schedule.spec.ts)
fi
