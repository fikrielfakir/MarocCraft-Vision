#!/bin/sh
# Runs before gunicorn / celery: apply migrations, optionally load demo data and build the index.
set -e

if [ "${RUN_MIGRATIONS:-true}" = "true" ]; then
  python manage.py migrate --noinput
fi

if [ "${SEED_DEMO:-false}" = "true" ]; then
  # Demo catalog + embeddings for CBIR_INDEXED_MODELS (idempotent).
  python manage.py seed_demo
  python manage.py generate_thumbnails
fi

if [ "${INDEX_ON_START:-false}" = "true" ]; then
  python manage.py index_catalog
fi

exec "$@"
