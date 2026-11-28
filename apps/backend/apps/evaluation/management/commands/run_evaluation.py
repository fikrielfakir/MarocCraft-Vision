import json
from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand

from apps.embeddings import services as embedding_services
from apps.catalog.models import ProductImage
from apps.evaluation import services


class Command(BaseCommand):
    help = "Build the evaluation query set (if needed) and evaluate one or more CBIR models."

    def add_arguments(self, parser):
        parser.add_argument("--dataset", default="v1")
        parser.add_argument("--models", nargs="*", help="Model versions (default: CBIR_INDEXED_MODELS)")
        parser.add_argument("--rebuild", action="store_true", help="Regenerate the query images")
        parser.add_argument("--seed", type=int, default=2026)
        parser.add_argument("--report-dir", default=str(settings.REPO_ROOT / "ai-research" / "reports"))

    def handle(self, *args, **opts):
        n = services.build_dataset(opts["dataset"], seed=opts["seed"], rebuild=opts["rebuild"])
        self.stdout.write(f"Dataset {opts['dataset']}: {n} queries")
        versions = opts["models"] or embedding_services.indexed_models()
        images = list(ProductImage.objects.all())
        summary = {}
        for version in versions:
            embedding_services.index_images_batch(images, version)  # no-op when already indexed
            run = services.run_evaluation(services.create_run(version, opts["dataset"]))
            if run.status != run.Status.COMPLETED:
                self.stderr.write(self.style.ERROR(f"{version}: {run.error_message}"))
                continue
            summary[version] = {"metrics": run.metrics, "breakdown": run.breakdown, "config": run.config, "run_id": run.pk}
            m = run.metrics
            self.stdout.write(self.style.SUCCESS(
                f"{version:18s} P@5={m['precision_at_5']:.3f} R@10={m['recall_at_10']:.3f} "
                f"MRR={m['mrr']:.3f} nDCG@10={m['ndcg_at_10']:.3f} latency={m['latency_mean_ms']:.0f}ms "
                f"(p95 {m['latency_p95_ms']:.0f}ms)"))
        if summary:
            self._write_report(Path(opts["report_dir"]), opts["dataset"], summary)

    def _write_report(self, directory: Path, dataset: str, summary: dict) -> None:
        directory.mkdir(parents=True, exist_ok=True)
        (directory / f"evaluation_{dataset}.json").write_text(json.dumps(summary, indent=2, ensure_ascii=False),
                                                              encoding="utf-8")
        lines = [f"# Évaluation CBIR — jeu de données `{dataset}`", "",
                 "Métriques calculées par `python manage.py run_evaluation` (voir apps/evaluation/services.py).", "",
                 "| Modèle | P@5 | R@10 | MRR | nDCG@10 | Top-1 exact | Latence moy. (ms) | P95 (ms) |",
                 "|---|---|---|---|---|---|---|---|"]
        for version, data in summary.items():
            m = data["metrics"]
            lines.append(f"| {version} | {m['precision_at_5']:.3f} | {m['recall_at_10']:.3f} | {m['mrr']:.3f} | "
                         f"{m['ndcg_at_10']:.3f} | {m['top1_exact_accuracy']:.3f} | {m['latency_mean_ms']:.0f} | "
                         f"{m['latency_p95_ms']:.0f} |")
        lines += ["", "## Robustesse par perturbation (MRR)", "",
                  "| Modèle | " + " | ".join(next(iter(summary.values()))["breakdown"].keys()) + " |",
                  "|---|" + "---|" * len(next(iter(summary.values()))["breakdown"])]
        for version, data in summary.items():
            lines.append(f"| {version} | " + " | ".join(f"{v['mrr']:.3f}" for v in data["breakdown"].values()) + " |")
        lines += ["", "## Cas d'échec (3 pires requêtes par modèle)", ""]
        for version, data in summary.items():
            lines.append(f"**{version}**")
            for f in data["config"].get("failures", [])[:3]:
                top = ", ".join(f"{t['name']} ({t['score']:.2f})" for t in f["top3"])
                lines.append(f"- `{f['perturbation']}` — attendu *{f['expected']}* ({f['expected_category']}), "
                             f"RR={f['rr']:.2f}, P@5={f['p5']:.2f} → top 3 : {top}")
            lines.append("")
        (directory / f"evaluation_{dataset}.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
        self.stdout.write(f"Report written to {directory}")
