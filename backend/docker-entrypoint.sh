#!/bin/sh
set -eu

# Build PostgreSQL JDBC URL if host/port/name are supplied individually
if [ -n "${DB_HOST:-}" ]; then
    : "${DB_PORT:?DB_PORT is required when DB_HOST is set}"
    : "${DB_NAME:?DB_NAME is required when DB_HOST is set}"
    export SPRING_PROFILES_ACTIVE="${SPRING_PROFILES_ACTIVE:-postgres}"
    export SPRING_DATASOURCE_URL="jdbc:postgresql://${DB_HOST}:${DB_PORT}/${DB_NAME}"
fi

# Automatically build HTTPS URL when Render injects AI_SERVICE_HOST via fromService
if [ -n "${AI_SERVICE_HOST:-}" ] && [ -z "${AI_SERVICE_URL:-}" ]; then
    export AI_SERVICE_URL="https://${AI_SERVICE_HOST}"
fi

exec java -jar /app/app.jar
