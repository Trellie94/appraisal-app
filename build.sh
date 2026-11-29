#!/bin/sh
# Bundles src/ into one self-contained page: public/index.html
set -e
mkdir -p public/vendor/leaflet
# Map library, served from this site so it does not depend on a third-party CDN
cp node_modules/leaflet/dist/leaflet.js node_modules/leaflet/dist/leaflet.css public/vendor/leaflet/
cp -R node_modules/leaflet/dist/images public/vendor/leaflet/
# Suburb outlines for the map overlay (made by tools/suburbs.py)
mkdir -p public/data && cp data/suburbs.json public/data/
out=public/index.html
{
echo '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Development Appraisals</title><link rel="stylesheet" href="/vendor/leaflet/leaflet.css"><script src="/vendor/leaflet/leaflet.js"></script><style>'
cat src/style.css
echo '</style></head><body><div id="app"></div><script>'
sed '/^if (typeof module/d' src/engine.js
sed '/^if (typeof module/d' src/samples.js
sed '/^if (typeof module/d' src/map.js
cat src/app.js
echo '</script></body></html>'
} > "$out"
echo "built $out ($(wc -c < "$out") bytes)"
