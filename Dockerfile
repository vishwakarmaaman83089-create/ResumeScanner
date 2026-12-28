# Runs the whole app in one place: the Node.js website and the private Python service.
# The database is separate: set DB_HOST, DB_USER and DB_PASSWORD where you host it.
FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends python3 python3-venv && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY nlp-service/requirements.txt nlp-service/
RUN python3 -m venv /venv && /venv/bin/pip install --no-cache-dir -r nlp-service/requirements.txt
COPY backend/package.json backend/package-lock.json backend/
RUN cd backend && npm ci --omit=dev
COPY . .
RUN mkdir -p backend/uploads && chown node backend/uploads

ENV NODE_ENV=production COOKIE_SECURE=true DB_PORT=4000 DB_NAME=resume_screener PORT=10000
USER node
CMD ["bash", "start.sh"]
