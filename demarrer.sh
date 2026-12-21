#!/bin/sh
cd "$(dirname "$0")"
( sleep 1.5; (xdg-open http://localhost:8000/dashboard || open http://localhost:8000/dashboard) >/dev/null 2>&1 ) &
exec python3 server.py "$@"
