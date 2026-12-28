#!/usr/bin/env bash
# Stop the Spark X2.6 API server started by start-api.sh (single slot, no draft).
set -euo pipefail
PIDS="$(pgrep -f 'llama-server .*Spark-X2.6-4B-abliterated' || true)"
if [[ -z "${PIDS}" ]]; then
  echo "No running Spark API server found."
  exit 0
fi
echo "Stopping API server PIDs: $PIDS"
kill $PIDS 2>/dev/null || true
sleep 2
kill -9 $PIDS 2>/dev/null || true
echo "Stopped."
