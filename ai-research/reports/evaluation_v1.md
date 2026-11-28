# Évaluation CBIR — jeu de données `v1`

Métriques calculées par `python manage.py run_evaluation` (voir apps/evaluation/services.py).

| Modèle | P@5 | R@10 | MRR | nDCG@10 | Top-1 exact | Latence moy. (ms) | P95 (ms) |
|---|---|---|---|---|---|---|---|
| mobilenet_v2_v1 | 0.488 | 0.897 | 1.000 | 0.942 | 1.000 | 130 | 154 |
| resnet50_v1 | 0.456 | 0.890 | 0.995 | 0.930 | 0.990 | 274 | 298 |
| siglip_vit_b16_v1 | 0.472 | 0.920 | 1.000 | 0.948 | 1.000 | 370 | 420 |
| clip_vit_b32_v1 | 0.482 | 0.910 | 0.995 | 0.944 | 0.990 | 124 | 132 |
| dinov2_vit_b14_v1 | 0.480 | 0.938 | 1.000 | 0.953 | 1.000 | 489 | 553 |
| color_hist_v1 | 0.336 | 0.773 | 0.812 | 0.766 | 0.760 | 6 | 9 |

## Robustesse par perturbation (MRR)

| Modèle | background | blur_jpeg | crop | low_light | rotation |
|---|---|---|---|---|---|
| mobilenet_v2_v1 | 1.000 | 1.000 | 1.000 | 1.000 | 1.000 |
| resnet50_v1 | 0.975 | 1.000 | 1.000 | 1.000 | 1.000 |
| siglip_vit_b16_v1 | 1.000 | 1.000 | 1.000 | 1.000 | 1.000 |
| clip_vit_b32_v1 | 0.975 | 1.000 | 1.000 | 1.000 | 1.000 |
| dinov2_vit_b14_v1 | 1.000 | 1.000 | 1.000 | 1.000 | 1.000 |
| color_hist_v1 | 0.663 | 1.000 | 1.000 | 0.397 | 1.000 |

## Cas d'échec (3 pires requêtes par modèle)

**mobilenet_v2_v1**
- `crop` — attendu *Panier tressé* (Vannerie), RR=1.00, P@5=0.20 → top 3 : Panier tressé (0.80), Sac en cuir artisanal (0.50), Cartable en cuir (0.44)
- `rotation` — attendu *Panier tressé* (Vannerie), RR=1.00, P@5=0.20 → top 3 : Panier tressé (0.84), Sac en cuir artisanal (0.53), Cartable en cuir (0.48)
- `low_light` — attendu *Panier tressé* (Vannerie), RR=1.00, P@5=0.20 → top 3 : Panier tressé (0.96), Sac en cuir artisanal (0.53), Collier berbère (0.47)

**resnet50_v1**
- `background` — attendu *Cartable en cuir* (Maroquinerie), RR=0.50, P@5=0.40 → top 3 : Sac en cuir artisanal (0.81), Cartable en cuir (0.81), Panier tressé (0.63)
- `crop` — attendu *Collier berbère* (Bijoux), RR=1.00, P@5=0.20 → top 3 : Collier berbère (0.95), Vase en terre cuite (0.56), Tagine en terre cuite (0.54)
- `rotation` — attendu *Collier berbère* (Bijoux), RR=1.00, P@5=0.20 → top 3 : Collier berbère (0.89), Tagine en terre cuite (0.53), Sac en cuir artisanal (0.53)

**siglip_vit_b16_v1**
- `crop` — attendu *Collier berbère* (Bijoux), RR=1.00, P@5=0.20 → top 3 : Collier berbère (0.96), Sac en cuir artisanal (0.80), Vase en terre cuite (0.79)
- `rotation` — attendu *Collier berbère* (Bijoux), RR=1.00, P@5=0.20 → top 3 : Collier berbère (0.90), Vase en terre cuite (0.72), Lanterne en laiton (0.72)
- `low_light` — attendu *Collier berbère* (Bijoux), RR=1.00, P@5=0.20 → top 3 : Collier berbère (0.98), Assiette zellige bleue (0.79), Sac en cuir artisanal (0.77)

**clip_vit_b32_v1**
- `background` — attendu *Cartable en cuir* (Maroquinerie), RR=0.50, P@5=0.40 → top 3 : Sac en cuir artisanal (0.89), Cartable en cuir (0.85), Panier tressé (0.73)
- `crop` — attendu *Collier berbère* (Bijoux), RR=1.00, P@5=0.20 → top 3 : Collier berbère (0.93), Panier tressé (0.66), Assiette zellige bleue (0.64)
- `rotation` — attendu *Collier berbère* (Bijoux), RR=1.00, P@5=0.20 → top 3 : Collier berbère (0.84), Panier tressé (0.62), Lanterne en laiton (0.60)

**dinov2_vit_b14_v1**
- `crop` — attendu *Panier tressé* (Vannerie), RR=1.00, P@5=0.20 → top 3 : Panier tressé (0.91), Sac en cuir artisanal (0.55), Cartable en cuir (0.44)
- `rotation` — attendu *Panier tressé* (Vannerie), RR=1.00, P@5=0.20 → top 3 : Panier tressé (0.93), Sac en cuir artisanal (0.51), Cartable en cuir (0.45)
- `low_light` — attendu *Panier tressé* (Vannerie), RR=1.00, P@5=0.20 → top 3 : Panier tressé (0.99), Sac en cuir artisanal (0.52), Cartable en cuir (0.42)

**color_hist_v1**
- `low_light` — attendu *Tagine en terre cuite* (Poterie), RR=0.00, P@5=0.00 → top 3 : Sac en cuir artisanal (0.21), Cartable en cuir (0.21), Tapis berbère à losanges (0.20)
- `low_light` — attendu *Panier tressé* (Vannerie), RR=0.00, P@5=0.00 → top 3 : Tagine en céramique bleue (0.16), Tapis amazigh tissé main (0.15), Assiette zellige bleue (0.15)
- `low_light` — attendu *Vase en terre cuite* (Poterie), RR=0.00, P@5=0.40 → top 3 : Tagine en céramique bleue (0.16), Tapis berbère à losanges (0.16), Tapis amazigh tissé main (0.15)

