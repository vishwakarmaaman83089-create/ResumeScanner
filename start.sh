#!/bin/bash
# Used by the Dockerfile: prepares the tables, then runs both servers. If either one stops, the host restarts the app.
cd "$(dirname "$0")"
(cd backend && node scripts/setup-db.js) || exit 1
(cd nlp-service && exec "${PYTHON:-/venv/bin/python}" -m uvicorn app.main:app --host 127.0.0.1 --port 8000) &
# Open the website only once the Python service answers
for _ in $(seq 120); do (exec 3<>/dev/tcp/127.0.0.1/8000) 2>/dev/null && break; sleep 1; done
(cd backend && exec node src/server.js) &
wait -n
exit 1
