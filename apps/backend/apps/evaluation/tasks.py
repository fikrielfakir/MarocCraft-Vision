from celery import shared_task

from .models import EvaluationRun
from .services import run_evaluation


@shared_task(name="evaluation.run_model_evaluation")
def run_model_evaluation(run_id: int) -> str:
    run = EvaluationRun.objects.select_related("model").get(pk=run_id)
    return run_evaluation(run).status
