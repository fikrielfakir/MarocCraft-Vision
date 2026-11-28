# Évaluation CBIR — jeu de données `v1`

Métriques calculées par `python manage.py run_evaluation` (voir apps/evaluation/services.py).

| Modèle | P@5 | R@10 | MRR | nDCG@10 | Top-1 exact | Latence moy. (ms) | P95 (ms) |
|---|---|---|---|---|---|---|---|
| mobilenet_v2_v1 | 0.665 | 0.102 | 0.972 | 0.737 | 0.958 | 172 | 302 |
| mobilenet_v2_ft_v1 | 0.729 | 0.126 | 0.942 | 0.790 | 0.921 | 157 | 265 |
| resnet50_v1 | 0.703 | 0.113 | 0.984 | 0.772 | 0.975 | 253 | 293 |
| resnet50_ft_v1 | 0.845 | 0.153 | 0.971 | 0.879 | 0.955 | 275 | 336 |

## Robustesse par perturbation (MRR)

| Modèle | background | blur_jpeg | crop | low_light | rotation |
|---|---|---|---|---|---|
| mobilenet_v2_v1 | 0.986 | 0.936 | 0.995 | 1.000 | 0.946 |
| mobilenet_v2_ft_v1 | 0.953 | 0.859 | 0.997 | 1.000 | 0.903 |
| resnet50_v1 | 0.986 | 0.952 | 0.993 | 1.000 | 0.991 |
| resnet50_ft_v1 | 0.970 | 0.916 | 0.993 | 1.000 | 0.973 |

## Cas d'échec (3 pires requêtes par modèle)

**mobilenet_v2_v1**
- `blur_jpeg` — attendu *Bijou — Jewellery from Essaouira (ancienne Mogador)* (Bijoux), RR=0.00, P@5=0.00 → top 3 : Poterie — Pottery in the city of Fez (0.55), Tapis — Moroccan artisanal tapissery (0.54), Maroquinerie — Leather at the Dyers' Souk in Marrakech (0.54)
- `blur_jpeg` — attendu *Maroquinerie — Babuchas 03 -- 2014 -- Marrakech, Marruecos* (Maroquinerie), RR=0.00, P@5=0.00 → top 3 : Poterie — Poterie el jadida (0.47), Luminaire — Lamps - panoramio (0.47), Poterie — Safi (0.45)
- `rotation` — attendu *Luminaire — Les Lumière de la Place Jamaa' El Fna* (Luminaires), RR=0.00, P@5=0.20 → top 3 : Luminaire — Dar Roof (0.55), Tapis — Des couleurs (0.53), Bijou — 2. The old Synagogue בית כנסת (0.53)

**mobilenet_v2_ft_v1**
- `blur_jpeg` — attendu *Bijou — Jewellery from Essaouira (ancienne Mogador)* (Bijoux), RR=0.00, P@5=0.00 → top 3 : Maroquinerie — The Bag Maker (0.74), Poterie — Medersa des Oudaïas - La Medersa des Oudaïas - une salle avec expositi (0.74), Tapis — Souk du Tapis à l'ancienne médina (0.73)
- `blur_jpeg` — attendu *Bijou — Amazigh jewelry* (Bijoux), RR=0.00, P@5=0.00 → top 3 : Maroquinerie — Leather goods, Morocco (0.76), Tapis — Handicrafts Products (Carpets) from Essaouira (ancienne Mogador) (0.71), Maroquinerie — Edward Westermarck collection - Museum of Cultures, Helsinki (0.71)
- `blur_jpeg` — attendu *Bijou — COLLECTIE TROPENMUSEUM Geregen halssnoer TMnr 6387-3* (Bijoux), RR=0.00, P@5=0.00 → top 3 : Poterie — Ceramic goods Fes (0.69), Poterie — Mosaico romano y colección de ánforas del Museo Arqueológico de Tetuán (0.69), Maroquinerie — Edward Westermarck collection - Museum of Cultures, Helsinki (0.69)

**resnet50_v1**
- `blur_jpeg` — attendu *Poterie — Ceramic goods Fes* (Poterie), RR=0.00, P@5=0.20 → top 3 : Poterie — Marchands de poteries - Fès - Médiathèque de l'architecture et du patr (0.54), Luminaire — Hanging Lamps (0.50), Maroquinerie — Arab Camp, near Fez, Morocco. (NBY 441036) (0.49)
- `blur_jpeg` — attendu *Poterie — Potier à son tour* (Poterie), RR=0.00, P@5=0.20 → top 3 : Bijou — Femme Amazigh (0.53), Maroquinerie — Arab Camp, near Fez, Morocco. (NBY 441036) (0.52), Poterie — "Eine beeindruckende Festung" (0.51)
- `blur_jpeg` — attendu *Luminaire — MarrakeshLight* (Luminaires), RR=0.12, P@5=0.80 → top 3 : Luminaire — Tienda de lámparas -- 2014 -- Plaza Djemaa el Fna, Marrakech, Marrueco (0.48), Luminaire — Lámparas en Plaza de Yamaa el Fna (0.46), Luminaire — Lamps shop at Djeema el Fnaa Square (0.45)

**resnet50_ft_v1**
- `blur_jpeg` — attendu *Bijou — Jewellery from Essaouira (ancienne Mogador)* (Bijoux), RR=0.00, P@5=0.00 → top 3 : Poterie — ASC Leiden - van Achterberg Collection - 08 - 02 - Deux hommes devant (0.88), Poterie — Marchands de poteries - Fès - Médiathèque de l'architecture et du patr (0.87), Poterie — "Eine beeindruckende Festung" (0.85)
- `blur_jpeg` — attendu *Maroquinerie — Leather handmade bags* (Maroquinerie), RR=0.00, P@5=0.00 → top 3 : Poterie — Moroccan pottery traditions (0.86), Poterie — Medersa des Oudaïas - La Medersa des Oudaïas - une salle avec expositi (0.86), Poterie — 2010-12-14 Morocco Agadir municipal museum exhibition (0.86)
- `blur_jpeg` — attendu *Poterie — Poterie el jadida* (Poterie), RR=0.00, P@5=0.20 → top 3 : Tapis — Souk du Tapis à l'ancienne médina (0.87), Tapis — The making of the Moroccan Amazigh carpet, 1946 (0.86), Bijou — Amazigh jewelry (0.86)

