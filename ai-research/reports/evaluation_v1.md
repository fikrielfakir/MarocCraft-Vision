# Évaluation CBIR — jeu de données `v1`

Métriques calculées par `python manage.py run_evaluation` (voir apps/evaluation/services.py).

| Modèle | P@5 | R@10 | MRR | nDCG@10 | Top-1 exact | Latence moy. (ms) | P95 (ms) |
|---|---|---|---|---|---|---|---|
| mobilenet_v2_v1 | 0.488 | 0.897 | 1.000 | 0.942 | 1.000 | 212 | 255 |
| resnet50_v1 | 0.456 | 0.890 | 0.995 | 0.930 | 0.990 | 532 | 1142 |
| color_hist_v1 | 0.336 | 0.773 | 0.812 | 0.766 | 0.760 | 11 | 12 |

## Robustesse par perturbation (MRR)

| Modèle | background | blur_jpeg | crop | low_light | rotation |
|---|---|---|---|---|---|
| mobilenet_v2_v1 | 1.000 | 1.000 | 1.000 | 1.000 | 1.000 |
| resnet50_v1 | 0.975 | 1.000 | 1.000 | 1.000 | 1.000 |
| color_hist_v1 | 0.663 | 1.000 | 1.000 | 0.397 | 1.000 |
