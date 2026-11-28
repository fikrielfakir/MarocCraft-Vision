# Modèles d’IA et données d’entraînement — MarocCraft Vision

## 1. Modèles comparés

Tous les modèles produisent un vecteur L2-normalisé par image ; la recherche est un cosinus exact (NumPy ou FAISS
`IndexIDMap(IndexFlatIP)`). Chaque modèle a son propre espace de vecteurs (jamais mélangés).

| Rôle | Modèle | Dim. | Source / licence | Bibliothèque |
|---|---|---|---|---|
| Baseline officielle (cahier, CNN) | **ResNet50** ImageNet | 2048 | Keras Applications | TensorFlow |
| CNN léger (vitesse, mobile) | **MobileNetV2** ImageNet | 1280 | Keras Applications | TensorFlow |
| Extension — image/texte | **SigLIP ViT-B/16** (WebLI) | 768 | `hf-hub:timm/ViT-B-16-SigLIP`, Apache-2.0 | open_clip |
| Alternative légère à SigLIP | **CLIP ViT-B/32** (LAION-2B) | 512 | `ViT-B-32` / `laion2b_s34b_b79k`, MIT | open_clip |
| Expérience — quasi-doublons | **DINOv2 ViT-B/14** (auto-supervisé) | 768 | `vit_base_patch14_dinov2.lvd142m`, Apache-2.0 | timm |
| Baseline sans apprentissage | Histogramme couleur HSV | 360 | — | NumPy |

Ajouter / indexer / évaluer : `python manage.py index_catalog --models siglip_vit_b16_v1` puis
`python manage.py run_evaluation --models resnet50_v1 mobilenet_v2_v1 siglip_vit_b16_v1 …`
(dépendances Transformer : `requirements/ai-extra.txt`).

## 2. Résultats mesurés (jeu `v1`, 100 requêtes, CPU)

Rapport complet : `ai-research/reports/evaluation_v1.md` (+ robustesse par perturbation et cas d’échec).

| Modèle | P@5 | R@10 | MRR | nDCG@10 | Latence moy. |
|---|---|---|---|---|---|
| MobileNetV2 | 0,488 | 0,897 | 1,000 | 0,942 | ~160 ms |
| CLIP ViT-B/32 | 0,482 | 0,910 | 0,995 | 0,944 | ~145 ms |
| DINOv2 ViT-B/14 | 0,480 | 0,938 | 1,000 | 0,953 | ~540 ms |
| SigLIP ViT-B/16 | 0,472 | 0,920 | 1,000 | 0,948 | ~390 ms |
| ResNet50 | 0,456 | 0,890 | 0,995 | 0,930 | ~310 ms |
| Histogramme couleur | 0,336 | 0,773 | 0,812 | 0,766 | ~8 ms |

**Lecture honnête.** Sur ce jeu, tous les modèles profonds ont un MRR ≈ 1 et un P@5 proche de son plafond
(~0,49, limité par le petit nombre de produits par catégorie : 2 bijoux → P@5 ≤ 0,4). Les requêtes sont des
**variantes des images du catalogue** (recadrage, rotation, lumière, fond, flou) : ce test mesure la robustesse de
la reconnaissance d’un même objet, **pas** la généralisation à de vraies photos d’autres objets. Il ne permet donc
pas de départager les modèles. Les différences attendues (SigLIP > CLIP > CNN sur des photos réelles de produits
non vus) doivent être vérifiées sur le **jeu réel** décrit en §4.

**Choix actuel.** `MobileNetV2` reste le modèle par défaut (meilleur P@5 mesuré, rapide, < 3 s même au premier appel
grâce au pré-chargement) ; `ResNet50` est la baseline officielle comparée. Le changement de modèle par défaut se
fait sans code : `CBIR_DEFAULT_MODEL=siglip_vit_b16_v1` si le jeu réel le confirme.

**Seuil τ par modèle.** Les échelles de score diffèrent : SigLIP/CLIP donnent ~0,6–0,8 à des produits sans
rapport, là où les CNN donnent ~0,45–0,55. `CBIR["MIN_SIMILARITY_BY_MODEL"]` fixe donc des seuils provisoires
(SigLIP 0,85, CLIP 0,75, autres 0,5), à régler sur les 10 objets hors catalogue ; surcharge sans code :
`CBIR_MIN_SIMILARITY_BY_MODEL='{"siglip_vit_b16_v1": 0.85}'`.

> Incident documenté : une première évaluation donnait SigLIP à MRR 0,24. Cause : des vecteurs de catalogue
> calculés avec un ancien code (incohérents avec les requêtes). Correctif : ré-indexation, et `index_catalog`
> recalcule désormais automatiquement les vecteurs d’un modèle dont le prétraitement a changé.

## 3. Sources de données (vérifiées le 26/11/2026)

| Source | Contenu | Licence | Usage conseillé |
|---|---|---|---|
| **Amazon Berkeley Objects (ABO)** — amazon-berkeley-objects.s3.amazonaws.com | 147 702 produits, 398 212 images catalogue (+ rotations 360°, 3D) ; mobilier, maison | **CC BY 4.0** (usage commercial autorisé, attribution « Amazon.com ») | pré-entraînement « retrieval produit » (métrique) |
| **Open Images V7** — storage.googleapis.com/openimages | ~9 M images, 20 638 classes, 600 classes avec boîtes | annotations CC BY 4.0 ; images listées CC BY 2.0 **à vérifier image par image** | objets « hors catalogue » pour régler τ, classes pottery / carpet / handbag / lantern |
| **Wikimedia Commons** — commons.wikimedia.org | photos d’artisanat marocain (poterie de Safi/Fès, tapis, lanternes, maroquinerie) | licence **par fichier** (CC BY / BY-SA / domaine public) | **photos réelles du domaine** ; garder auteur + licence (`SOURCES.md`) |
| Stanford Online Products (SOP) | 120 k images de 22 k produits (eBay) | non confirmée — usage recherche | benchmark académique de retrieval |
| Products-10K (JD.com) | 10 000 produits | non confirmée | benchmark académique |
| **Vos propres photos / artisans** | photos prises avec autorisation | à vous (accord écrit des artisans) | **la meilleure source** pour le jeu de test réel |

Wikimedia : la catégorie « Pottery_of_Morocco » n’existe pas. Catégories réelles trouvées via l’API :
« Pottery in Morocco », « Safi (Morocco) Pottery », « Moroccan tajines pottery », « Rugs and carpets of Morocco »,
« Berber carpets » (`scripts/fetch_commons.py --list "Moroccan pottery"`) — le script récupère la licence et l’auteur de chaque fichier
(`prop=imageinfo&iiprop=extmetadata`) et refuse les fichiers sans licence libre.

## 4. Jeu de test réel (exigé par le cahier)

Structure prête dans `data/test_queries/` :

- **60 requêtes** : 30 vraies photos prises au téléphone d’objets du catalogue + 30 images du catalogue **retirées de
  l’index** ;
- **10 objets hors catalogue** (pour régler le seuil τ : ils doivent renvoyer `no_relevant_result`) ;
- `queries.csv` : `query_file, expected_product_sku, expected_subcategory, kind (phone|held_out|out_of_catalog)`.

P@5 / P@10 se calculent par **sous-catégorie** (tagine, tapis…) — le champ `subcategory` existe désormais.

## 5. Améliorer ResNet50 / MobileNetV2 (fine-tuning)

Les CNN ImageNet reconnaissent des objets génériques ; pour des motifs d’artisanat très proches, un
**apprentissage métrique** améliore nettement le classement :

1. **Données** : ≥ 150 images par catégorie, idéalement ≥ 2 vues par produit (ABO pour démarrer + photos du domaine).
   Séparer train / validation **par produit** (jamais la même pièce des deux côtés).
2. **Modèle** : backbone ResNet50 ou MobileNetV2 (`include_top=False, pooling="avg"`), tête `Dense(256)` + L2-norm.
3. **Perte** : triplet (*semi-hard*) ou ArcFace sur l’identifiant produit ; augmentations = celles de l’évaluation
   (recadrage, rotation, lumière, fond, flou).
4. **Protocole** : geler le backbone 5 époques, puis dégeler les derniers blocs avec un faible taux (1e-5) ;
   sélectionner sur le P@5 de validation ; ré-indexer le catalogue avec le nouveau modèle (nouvelle `version`,
   ex. `resnet50_ft_v1`, ajoutée au registre).
5. **Comparer** dans le laboratoire IA (même jeu de requêtes réel, mêmes métriques).

Sans GPU : Google Colab / Kaggle Notebooks suffisent pour quelques milliers d’images.
