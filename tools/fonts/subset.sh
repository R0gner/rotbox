#!/usr/bin/env bash
# Makes the two small font files of the interface, see README.md
set -euo pipefail
from=$1 to=$(dirname "$0")/../../src/look/fonts
letters='U+0020-007E,U+00A0-00FF,U+0131,U+0152,U+0153,U+0160,U+0161,U+0178,U+017D,U+017E,U+2010,U+2013,U+2014,U+2018-201A,U+201C-201E,U+2022,U+2026,U+202F,U+20AC,U+2212,U+221E,U+2060'
for name in Rowdies Gabarito; do
  uvx --from 'fonttools[woff]' pyftsubset "$from/$name.ttf" --unicodes="$letters" --layout-features='kern,liga,tnum,lnum,mark,mkmk,ccmp,locl' --flavor=woff2 --output-file="$to/${name,,}.woff2"
done
