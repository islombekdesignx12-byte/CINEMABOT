#!/usr/bin/env bash
# Manual backup:  sudo -u islombek bash /opt/islombek-studios/deployment/backup.sh [label]
cd /opt/islombek-studios/backend && exec /opt/islombek-studios/.venv/bin/python -m app.backup --label "${1:-manual}"
