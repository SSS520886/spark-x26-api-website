#!/usr/bin/env bash
#
# Spark X2.6 4B Abliterated — OpenAI-compatible inference API
# No draft model, single slot, q8 KV cache, unlimited generation (natural EOS stop).
#
# Configurable environment variables:
#   PORT        listen port            (default 18092)
#   HOST        bind address           (default 127.0.0.1; use 0.0.0.0 to expose on LAN/public host)
#   CTX_SIZE    prompt context tokens  (default 32768; safe on 8 GiB RAM; upper bound ~65536)
#   THREADS     CPU threads             (default 4)
#   MODEL_ID    API model identifier   (default spark-x2.6-4b-abliterated)
#   MODEL_FILE  GGUF weight path        (override default relative path)
#   LLAMA_BIN_DIR  llama.cpp build/bin directory (override default relative path)
#
set -euo pipefail

BASE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
MAIN="${MODEL_FILE:-$BASE/models/abliterated/Spark-X2.6-4B-abliterated-Q4_K_M.gguf}"
BIN="${LLAMA_BIN_DIR:-$BASE/llama.cpp/build/bin}"
export LD_LIBRARY_PATH="$BIN"

PORT="${PORT:-18092}"
HOST="${HOST:-127.0.0.1}"
CTX_SIZE="${CTX_SIZE:-32768}"
THREADS="${THREADS:-4}"
MODEL_ID="${MODEL_ID:-spark-x2.6-4b-abliterated}"

if [[ ! -f "$MAIN" ]]; then
  echo "ERROR: model file not found: $MAIN" >&2
  exit 1
fi

exec "$BIN/llama-server" \
  -m "$MAIN" \
  -t "$THREADS" \
  -ngl 0 \
  -np 1 \
  -c "$CTX_SIZE" \
  -ctk q8_0 -ctv q8_0 \
  --jinja \
  --host "$HOST" \
  --port "$PORT" \
  --alias "$MODEL_ID"
# Notes:
# - No -md / --spec-* flags: draft model removed on purpose.
# - n_predict defaults to -1 (infinity): generation runs until the model emits EOS;
#   there is no hard character/token output cap on the server side.
# - llama.cpp server applies no request rate limiting; CORS defaults to "*".
