# ==============================================================================
# AttendEase Backend Production Container
# ==============================================================================
FROM node:18-alpine AS base

# Install security updates & build dependencies
RUN apk add --no-cache libc6-compat python3 make g++

WORKDIR /app

# Install production dependencies
COPY package*.json ./
RUN npm ci --only=production && npm cache clean --force

# Copy application source
COPY . .

# Set secure node environment
ENV NODE_ENV=production
ENV PORT=8011

EXPOSE 8011

# Health check endpoint
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:8011/health || exit 1

# Run as unprivileged node user
USER node

CMD ["node", "index.js"]
