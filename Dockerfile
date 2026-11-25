# Root Dockerfile pointing to backend
FROM node:18-alpine

WORKDIR /app

RUN apk add --no-cache libc6-compat python3 make g++

COPY backend/package*.json ./
RUN npm ci --only=production && npm cache clean --force

COPY backend/ ./

ENV NODE_ENV=production
ENV PORT=8011

EXPOSE 8011

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:8011/health || exit 1

USER node

CMD ["node", "index.js"]
