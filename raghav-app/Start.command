#!/bin/bash
# Double-click to open the app. Keep this window open while you use it.
cd "$(dirname "$0")" || exit 1
(sleep 1; open "http://127.0.0.1:4817") &
exec python3 server.py
