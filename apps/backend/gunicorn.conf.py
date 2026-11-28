"""Gunicorn configuration for the API container.

One worker process keeps a single copy of the models in RAM (TensorFlow/PyTorch are large);
threads give concurrency. The default model and its index are warmed up before the worker
accepts traffic, so the first visual search is as fast as the next ones.
"""
import os

bind = f"0.0.0.0:{os.environ.get('PORT', '8000')}"
workers = int(os.environ.get("GUNICORN_WORKERS", "1"))
threads = int(os.environ.get("GUNICORN_THREADS", "4"))
worker_class = "gthread"
timeout = int(os.environ.get("GUNICORN_TIMEOUT", "120"))
graceful_timeout = 30
max_requests = 1000          # recycle workers to bound memory growth
max_requests_jitter = 100
accesslog = "-"
errorlog = "-"
forwarded_allow_ips = "*"    # behind Caddy / the platform proxy


def post_worker_init(worker):
    if os.environ.get("CBIR_WARMUP", "true").lower() in {"1", "true", "yes"}:
        from apps.embeddings.services import warmup

        warmup()
