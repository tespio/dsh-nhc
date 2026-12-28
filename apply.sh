#!/usr/bin/env bash
set -euo pipefail

usage() {
  echo "usage: $0 [--check] <upstream-checkout>" >&2
  exit 2
}

check_only=0
if [[ "${1:-}" == "--check" ]]; then
  check_only=1
  shift
fi
[[ $# -eq 1 ]] || usage
repo="$1"
dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
expected="a27af8b2726eccfcbdbffc1c79b5100248bb81bc"

git -C "$repo" rev-parse --is-inside-work-tree >/dev/null 2>&1 || {
  echo "error: $repo is not a git checkout" >&2
  exit 1
}

actual="$(git -C "$repo" rev-parse HEAD)"
if [[ "${DSH_NHC_SKIP_REVISION_CHECK:-0}" != "1" && "$actual" != "$expected" ]]; then
  echo "error: expected upstream dsh-v0.4.0-rc.1 commit $expected, found $actual" >&2
  echo "       set DSH_NHC_SKIP_REVISION_CHECK=1 to override" >&2
  exit 1
fi

patches=("$dir"/patches/*.patch)
[[ ${#patches[@]} -gt 0 ]] || {
  echo "error: no patches found in $dir/patches" >&2
  exit 1
}

for patch in "${patches[@]}"; do
  git -C "$repo" apply --check "$patch"
done

if [[ $check_only -eq 1 ]]; then
  echo "patch check passed for $repo ($actual)"
  exit 0
fi

for patch in "${patches[@]}"; do
  git -C "$repo" apply "$patch"
  echo "applied $(basename "$patch")"
done
echo "dsh-nhc applied to $repo"
