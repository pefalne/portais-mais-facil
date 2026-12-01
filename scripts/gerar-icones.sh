#!/bin/sh
# Gera icones/icone-{16,32,48,128}.png a partir de icones/icone.svg usando o Chrome headless.
# Uso: sh scripts/gerar-icones.sh   (defina CHROME se o Chrome estiver em outro caminho)
set -e
cd "$(dirname "$0")/.."
CHROME="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
TMP="$(mktemp -d)"
for N in 16 32 48 128; do
  cat > "$TMP/icone.html" <<HTML
<!doctype html><html><head><style>html,body{margin:0;background:transparent}img{display:block;width:${N}px;height:${N}px}</style></head>
<body><img src="file://$PWD/icones/icone.svg"></body></html>
HTML
  "$CHROME" --headless=new --disable-gpu --hide-scrollbars --allow-file-access-from-files \
    --default-background-color=00000000 --window-size=${N},${N} \
    --screenshot="$PWD/icones/icone-${N}.png" "file://$TMP/icone.html" >/dev/null 2>&1
  echo "icones/icone-${N}.png"
done
rm -rf "$TMP"
