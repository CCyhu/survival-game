#!/bin/bash
# Static hard-rule checks for the make.fun entry. Run from repo root.
cd "$(dirname "$0")/../../../.." || exit 1
fail=0; ok(){ echo "OK   $*"; }; bad(){ echo "FAIL $*"; fail=1; }
sha256sum -c --quiet .agents/skills/makefun-contest-check/scripts/protected.sha256 && ok "protected files (vendor, LICENSE, main.ts, serve.ts, shots.json) unchanged" || bad "protected files changed"
if grep -rnE '\beval\s*\(|new\s+Function|serviceWorker|document\.cookie|setTimeout\s*\(\s*["'"'"'`]' game/ ; then bad "forbidden API found"; else ok "no eval/new Function/serviceWorker/cookie"; fi
if grep -rnoE "(https?:)?//[a-zA-Z0-9.-]+\.(com|net|org|io|dev|app|googleapis|gstatic|cn)[^\"' )]*" game/ | grep -vE 'w3\.org/(2000|1999)/' ; then bad "possible external URL in game/ (check above)"; else ok "no external URLs"; fi
n=$(find game -type f | wc -l); b=$(du -sb game | cut -f1); ih=$(stat -c%s game/index.html)
[ "$n" -le 993 ] && [ "$b" -le 50331648 ] && [ "$ih" -le 1048576 ] && ok "game/: $n files, $b bytes, index.html $ih bytes" || bad "game/ size limits"
find game -name '*_preview*' -o -name '*.bak' -o -name '*.tmp' | grep . && bad "scratch files in game/" || ok "no scratch files"
for f in game/src/*.js; do node --input-type=module --check < "$f" 2>/dev/null || { node --check "$f" 2>&1 | head -3; bad "syntax: $f"; }; done; ok "syntax checked"
python3 - <<'PY' || fail=1
import glob,os,sys
from PIL import Image
fs=sorted(glob.glob('screenshots/*'))
bad=0
if not 3<=len(fs)<=4: print('FAIL screenshot count',len(fs)); bad=1
for f in fs:
    w,h=Image.open(f).size; s=os.path.getsize(f)
    good = s<=262144 and max(w,h)<=1280 and min(w,h)>=480 and f.lower().endswith(('.png','.jpg','.jpeg'))
    print(('OK  ' if good else 'FAIL'),f,w,'x',h,s,'bytes'); bad|= (not good)
sys.exit(bad)
PY
rm -rf /tmp/mf-out1 /tmp/mf-out2
MAKEFUN_OUTPUT_DIR=/tmp/mf-out1 node main.ts && MAKEFUN_OUTPUT_DIR=/tmp/mf-out2 node main.ts && diff -r /tmp/mf-out1 /tmp/mf-out2 >/dev/null && ok "main.ts deterministic (dossier sha $(sha256sum /tmp/mf-out1/dossier.json | cut -c1-16))" || bad "main.ts not deterministic / failed"
[ $fail = 0 ] && echo "ALL CHECKS PASSED" || { echo "SOME CHECKS FAILED"; exit 1; }
