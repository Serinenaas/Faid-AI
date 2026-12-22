#!/usr/bin/env bash
# One-command start for macOS and Linux.
set -euo pipefail
cd "$(dirname "$0")/backend"
if [ ! -f .venv/installed.txt ]; then
  python3 -m venv .venv
  .venv/bin/python -m pip install --disable-pip-version-check -r requirements.txt
  echo ok > .venv/installed.txt
fi
echo "FAÏD AI Materials opens at http://127.0.0.1:8020"
HOST=127.0.0.1
# "./start.sh phone" also accepts phones on the same Wi-Fi. There is no login.
if [ "${1:-}" = phone ]; then HOST=0.0.0.0; echo "On your phone, open http://<address of this computer>:8020"; fi
exec .venv/bin/python -m uvicorn app.main:app --host "$HOST" --port 8020
