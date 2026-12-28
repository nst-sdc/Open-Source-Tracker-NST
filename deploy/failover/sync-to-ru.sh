#!/usr/bin/env bash
# Run from your Mac. Copies today's tracker data from Pune to the RU backup
# and deploys (or updates) the read-only backup there.
# Safe to re-run: run it daily (or after big changes) to refresh the backup.
set -euo pipefail
SSH="ssh -o BatchMode=yes -o ConnectTimeout=20 -o ServerAliveInterval=15 -o ServerAliveCountMax=4"
cd "$(dirname "$0")"
DAY=${1:-$(date -u +%F)}

echo "1/4 latest Pune image and data backup ($DAY)…"
TAG=""
for try in 1 2 3 4 5; do TAG=$($SSH nst-cluster 'kubectl -n opensource-tracker get deploy opensource-tracker -o jsonpath="{.spec.template.spec.containers[0].image}"' 2>/dev/null | sed 's/.*://') || true; [ -n "$TAG" ] && break; sleep 10; done
[ -n "$TAG" ] || { echo "could not read the Pune image tag"; exit 1; }
echo "   image tag: $TAG"

echo "2/4 copying data Pune -> RU…"
# The link to Pune drops now and then, so try a few times.
for try in 1 2 3 4 5; do
  if $SSH nst-cluster "P=\$(kubectl -n opensource-tracker get pod -l app=valkey -o name | head -1); kubectl -n opensource-tracker exec \$P -- cat /backups/dump-$DAY.rdb" 2>/dev/null \
    | $SSH nst-rn1 'cat > ~/tracker-backup/data/dump.rdb.new && [ $(stat -c %s ~/tracker-backup/data/dump.rdb.new) -gt 1000000 ] && head -c 5 ~/tracker-backup/data/dump.rdb.new | grep -q REDIS && mv ~/tracker-backup/data/dump.rdb.new ~/tracker-backup/data/dump.rdb && ls -lh ~/tracker-backup/data/dump.rdb'; then
    break
  fi
  [ "$try" = 5 ] && { echo "   copy failed 5 times; the old backup data is unchanged"; exit 1; }
  echo "   link dropped, retrying ($try)…"; sleep 15
done

echo "3/4 deploying the backup on RU…"
sed "s/IMAGE_TAG/$TAG/" ru-backup.yaml | $SSH nst-rn1 '
  K="sudo -n k3s kubectl"
  $K apply -f - >/dev/null
  $K -n opensource-tracker-backup get secret kv-rest-secret >/dev/null 2>&1 \
    || $K -n opensource-tracker-backup create secret generic kv-rest-secret --from-literal=token="$(openssl rand -hex 32)" >/dev/null
  $K -n opensource-tracker-backup rollout restart deploy/valkey deploy/kv-rest deploy/opensource-tracker >/dev/null
  $K -n opensource-tracker-backup rollout status deploy/opensource-tracker --timeout=300s'

echo "4/4 checking the backup answers…"
$SSH nst-rn1 'sudo -n k3s kubectl -n opensource-tracker-backup run probe-$RANDOM --rm -i --restart=Never --image=curlimages/curl:8.10.1 -- \
  curl -s -o /dev/null -w "health %{http_code}\n" http://opensource-tracker.opensource-tracker-backup.svc/api/health' 2>/dev/null | grep health
echo "done."
