# MarocCraft Vision API — production image (Django + DRF + CBIR engine).
#   docker build -t maroccraft-api apps/backend
#   docker build -t maroccraft-api --build-arg WITH_TRANSFORMERS=1 apps/backend   # + SigLIP/CLIP/DINOv2
FROM python:3.12-slim AS base

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    DJANGO_SETTINGS_MODULE=config.settings.production \
    TF_CPP_MIN_LOG_LEVEL=2 \
    # model weights (Keras / Hugging Face) are cached in a volume, not re-downloaded on every deploy
    KERAS_HOME=/data/models/keras \
    HF_HOME=/data/models/huggingface \
    MEDIA_ROOT=/data/media \
    CBIR_INDEX_DIR=/data/indexes \
    CBIR_FINETUNED_DIR=/data/models/finetuned

RUN apt-get update \
    && apt-get install -y --no-install-recommends libgomp1 curl \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY requirements/ requirements/
ARG WITH_TRANSFORMERS=0
RUN pip install -r requirements/production.txt \
    && if [ "$WITH_TRANSFORMERS" = "1" ]; then \
         pip install -r requirements/ai-extra.txt --extra-index-url https://download.pytorch.org/whl/cpu; \
       fi

COPY . .
RUN DJANGO_SECRET_KEY=build-only-secret-key-not-used-at-runtime-0123456789abcdef \
    DJANGO_ALLOWED_HOSTS=build python manage.py collectstatic --noinput \
    && useradd --create-home --uid 10001 app \
    && mkdir -p /data/media /data/indexes /data/models \
    && chown -R app:app /data /app
USER app

EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=120s --retries=3 \
    CMD curl -fsS http://localhost:8000/api/v1/health/ || exit 1
ENTRYPOINT ["./docker-entrypoint.sh"]
CMD ["gunicorn", "config.wsgi:application", "-c", "gunicorn.conf.py"]
