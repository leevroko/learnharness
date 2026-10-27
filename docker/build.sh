#!/usr/bin/env bash
# Fork-local docker build driver (leevroko, 2026-10-27): runs the CI linux
# pipeline (docs/desktop-release.md steps 1-6, deb target only) inside the
# builder image. Usage: bash docker/build.sh [step...] — default: all steps.
# Individual steps: npm-ci | typecheck | test | build | server | smoke | deb
# Each step FAILS THE RUN (a soft `;` chain let a broken payload package
# itself once — never again).
set -euo pipefail
cd "$(dirname "$0")/.."

IMAGE=learnharness-builder:26
docker build -q -t "$IMAGE" -f docker/Dockerfile docker/ >/dev/null

STEPS="${*:-npm-ci typecheck test build server smoke deb}"
declare -A CMD=(
	[npm-ci]='npm ci'
	[typecheck]='npm run typecheck'
	[test]='npm test'
	[build]='npm run build'
	[server]='node scripts/build-server.mjs'
	[smoke]='node scripts/smoke-server.mjs --electron'
	[deb]='npx electron-builder --linux deb --x64 --publish never'
)

SCRIPT=""
for step in $STEPS; do
	[ -n "${CMD[$step]:-}" ] || { echo "unknown step: $step" >&2; exit 2; }
	SCRIPT+="echo '=== step: $step ==='; { ${CMD[$step]} || { echo \"STEP FAILED: $step\"; exit 1; } }; "
done
SCRIPT+='echo ALL_STEPS_OK'

mkdir -p .cache/electron .cache/electron-builder .cache/npm
exec docker run --rm \
	-u "$(id -u):$(id -g)" \
	-v "$PWD":/work \
	-e HOME=/work \
	"$IMAGE" bash -c "$SCRIPT"
