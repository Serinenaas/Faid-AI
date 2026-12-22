#!/usr/bin/env bash
# One-command start for macOS and Linux.
set -euo pipefail
cd "$(dirname "$0")/backend"
if [ ! -f .venv/installed.txt ]; then
  python3 -m venv .venv
  .venv/bin/python -m pip install --disable-pip-version-check -r requirements.txt
  echo ok > .venv/installed.txt
fi
echo "FAÏD AI opens at http://127.0.0.1:8000"
exec .venv/bin/python -m uvicorn app.main:app --port 8000
