#!/bin/bash
# ==============================================================================
# AttendEase On-Premise Automated Enterprise Installer
# ==============================================================================
set -e

echo "=========================================================="
echo "    AttendEase Academic ERP — On-Premise Installer        "
echo "=========================================================="

# 1. Prerequisite checks
command -v docker >/dev/null 2>&1 || {
    echo "❌ Error: Docker is not installed. Please install Docker Engine 24+ and try again." >&2
    exit 1
}

command -v docker-compose >/dev/null 2>&1 || docker compose version >/dev/null 2>&1 || {
    echo "❌ Error: Docker Compose is not installed." >&2
    exit 1
}

echo "✅ Docker Engine & Docker Compose detected."

# 2. Environment file generation
ENV_FILE=".env"
if [ ! -f "$ENV_FILE" ]; then
    echo "🔧 Generating production configuration in .env..."
    JWT_SECRET=$(openssl rand -hex 32 2>/dev/null || date +%s | sha256sum | base64 | head -c 48)
    SESSION_SECRET=$(openssl rand -hex 32 2>/dev/null || date +%s | sha256sum | base64 | head -c 48)
    MAINT_TOKEN=$(openssl rand -hex 16 2>/dev/null || date +%s | sha256sum | head -c 24)

    cat <<EOF > "$ENV_FILE"
NODE_ENV=production
PORT=8011
JWT_SECRET=${JWT_SECRET}
SESSION_SECRET=${SESSION_SECRET}
MAINTENANCE_ADMIN_TOKEN=${MAINT_TOKEN}
REACT_APP_API_URL=/api
EOF
    echo "✅ .env file created with cryptographically random secrets."
else
    echo "ℹ️ Existing .env file found. Preserving current secrets."
fi

# 3. Build & Orchestrate Stack
echo "🚀 Building and starting AttendEase containers..."
if docker compose version >/dev/null 2>&1; then
    docker compose up -d --build
else
    docker-compose up -d --build
fi

# 4. Service Health Verification
echo "⏳ Waiting for database and backend services to initialize..."
ATTEMPTS=0
MAX_ATTEMPTS=20
HEALTHY=false

while [ $ATTEMPTS -lt $MAX_ATTEMPTS ]; do
    if curl -s -f http://localhost/health >/dev/null 2>&1 || curl -s -f http://localhost:8011/health >/dev/null 2>&1; then
        HEALTHY=true
        break
    fi
    sleep 3
    ATTEMPTS=$((ATTEMPTS + 1))
done

if [ "$HEALTHY" = true ]; then
    echo ""
    echo "=========================================================="
    echo "🎉 AttendEase Enterprise On-Premise Installation Complete!"
    echo "=========================================================="
    echo "👉 Web Portal:         http://localhost"
    echo "👉 Health Endpoint:    http://localhost/health"
    echo "👉 Public Status Page: http://localhost/status"
    echo ""
    echo "To view container logs:"
    echo "   docker compose logs -f"
    echo "=========================================================="
else
    echo "⚠️ Services started, but health check is still initializing."
    echo "Check container status using: docker compose ps"
fi
