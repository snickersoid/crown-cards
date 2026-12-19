set -e
setarb() {
python3 - "$1" <<'PY'
import json,sys
p='/root/projects/crowncards/data/cards.json'
d=json.load(open(p))
for c in d['cards']:
    if c['name']=='Арбалетчик': c['power']=int(sys.argv[1])
json.dump(d,open(p,'w'),ensure_ascii=False,indent=1)
PY
}
for arb in 5 6; do
  setarb $arb
  echo "=== Арбалетчик $arb ==="
  for o in 0 500000 900000; do
    OFF=$o node diag.mjs 1500 | sed -n '3,4p'
  done
done
