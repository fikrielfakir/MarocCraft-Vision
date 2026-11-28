# Fine-tuning sur photos d'artisanat marocain — `finetune_v1`

Généré par `ai-research/training/finetune_cnn.py`. Requêtes = images de test (15 % par catégorie, jamais vues à l'entraînement) ; galerie = images d'entraînement + validation ; pertinent = même catégorie.

| Modèle | Embedding | P@1 | P@5 | P@10 | mAP@10 | Classif. test |
|---|---|---|---|---|---|---|
| mobilenet_v2 ImageNet (base) | — | 0.836 | 0.761 | 0.648 | 0.822 | — |
| **mobilenet_v2_ft_v1** | 256 | 0.803 | 0.721 | 0.682 | 0.792 | 0.721 |
| resnet50 ImageNet (base) | — | 0.754 | 0.679 | 0.625 | 0.743 | — |
| **resnet50_ft_v1** | 256 | 0.787 | 0.787 | 0.762 | 0.812 | 0.770 |

Images par catégorie : {'bijoux': 48, 'luminaires': 65, 'maroquinerie': 49, 'poterie': 155, 'tapis': 75, 'vannerie': 23} — sources : _rejected, commons, hf_pottery.
Découpage : {'train': 293, 'val': 61, 'test': 61} (graine 2026).
