# Sources des images du catalogue

Chaque image importée par `load_catalog` garde sa source et sa licence (champs `source` / `license` de
`ProductImage`). Ce fichier résume les provenances pour le rapport.

| Source | Nombre d'images | Licence | Attribution requise |
|---|---|---|---|
| Kit UI MarocCraft Vision (illustrations, démo) | 20 | usage projet | — |
| Photos d'artisans (autorisation écrite) | _à compléter_ | tous droits réservés, usage accordé | nom de l'atelier |
| Wikimedia Commons (`scripts/fetch_commons.py`, nettoyé par CLIP) — **catalogue + entraînement** | 271 (`data/catalog_commons.csv`) | CC BY / CC BY-SA / CC0 / domaine public, par fichier | auteur + licence + lien (dans la description du produit et sur l'image) |
| yassamina/Pottery__Dataset (Hugging Face) — **entraînement local uniquement** | 51 (identiques dans `yassamina/pottery` et `pottery_dataset`) | non précisée → jamais publiées dans le catalogue | — |
| MORARTH-1K (Zenodo, 16 classes) | 0 — accès restreint, demande à faire | CC BY 4.0 | citer le DOI 10.5281/zenodo.15663867 |
| Amazon Berkeley Objects (pré-entraînement uniquement) | _à compléter_ | CC BY 4.0 | « Amazon.com » |

Règles : pas d'image sans licence connue ; pas de photo de personne identifiable sans accord ; conserver le
fichier `commons_metadata.csv` produit par le script.
