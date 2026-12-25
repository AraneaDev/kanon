#!/usr/bin/env bash
# Regenerate the screenshots in docs/media/.
#
#   bash tools/screenshots/make.sh            every shot
#   bash tools/screenshots/make.sh report     just the report shot
#   bash tools/screenshots/make.sh pane       the two pane images (SVG)
#
# Every shot runs the real CLI against a planted repository. Nothing here
# starts a Claude Code session or spends a token, so this is free to run as
# often as you like.
#
# The first run is the one exception to "offline": it installs pyte and pillow
# from PyPI into the virtualenv below, which needs the network. Every run after
# that makes no network request at all.
#
# Dependencies go in a virtualenv beside this script rather than in the system
# python, which on most distributions refuses the install anyway (PEP 668).
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
venv="$here/.venv"

if [ ! -x "$venv/bin/python" ]; then
  echo "creating virtualenv in $venv"
  python3 -m venv "$venv"
  "$venv/bin/pip" install --quiet --upgrade pip
  "$venv/bin/pip" install --quiet -r "$here/requirements.txt"
fi

exec "$venv/bin/python" "$here/screenshots.py" "${1:-all}"
