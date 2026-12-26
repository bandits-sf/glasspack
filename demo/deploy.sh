#!/usr/bin/env bash
# Builds the page and puts it on Vercel, in the project "glasspack". Needs the vercel command, logged in.
set -euo pipefail
cd "$(dirname "$0")/.."
node web/build.mjs
node demo/build.mjs
cd out/site
[[ -f .vercel/project.json ]] || vercel link --yes --project glasspack
vercel deploy --prod --yes
