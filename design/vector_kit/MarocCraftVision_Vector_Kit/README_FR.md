# MarocCraft Vision — Pack vectoriel intégral

**142 fichiers SVG indépendants** et leur aperçu PNG. Ce sont des dessins vectoriels (paths, shapes, gradients), pas des PNG encapsulés dans des SVG.

## Dossiers

- `01_Brand` : emblème, variantes et logotypes
- `02_UI_Icons` : navigation, actions, paramètres, filtres, IA
- `03_Craft_Categories` : pictogrammes artisanaux
- `04_Illustrations_AI` : analyse d'image, recherche CBIR, états vides, IA
- `05_Motifs_Ornements` : étoiles, zellige, arches, frises et vagues
- `06_Vector_Backgrounds` : fonds vectoriels mobiles, dont un transparent
- `07_UI_Components` : badges, boutons, scan corners et loaders
- `08_Existing_Craft_Vectors` : les 11 vecteurs déjà créés dans le pack précédent

**Palette :** vert `#0B4D3F`, doré `#D8A247`, ivoire `#FFF9F0`, terracotta `#B96343`.

## React Native / Expo

SVG : `npx expo install react-native-svg` puis `npm install --save-dev react-native-svg-transformer` (adapter Metro selon votre projet), ou transformer les icônes en composants via SVGR.

PNG : `require('./assets/...png')` dans `<Image />`.

## Écrans concernés

Accueil : Brand + backgrounds `green_hero_header`, `dark_green_zellige` + catégorie icons + UI Icons.
Recherche visuelle : `scan_photo`, `camera_upload`, `scan_corners`, `gallery`, `camera`, `replace`.
Analyse : `analysis_ai`, `ai_processing`, `analysis_ring`, `progress`.
Résultats et filtres : `similar_products`, `filter`, `sliders`, `sort`, `similarity_92`, `similarity_87`.
Aucun résultat : `no_results`.
Fiche produit : `heart`, `share`, `location`, `contact`, `stars`.
Artisans : `artisan_market`, `profile`, `location`, `award`, `heart`.
Favoris / Profil : `no_favorites`, `history`, `language`, `settings`, `privacy`.
Administration : `chart`, `box`, `layers`, `upload_product`, `comparison_metrics`.
Laboratoire IA : `analysis_ai`, `chip`, `compare`, `chart`.

## Bonnes pratiques

- Les SVG sont indépendants de la résolution. Les PNG sont des aperçus.
- Pour les fonds mobiles, utilisez une image adaptative `cover` ou les `viewBox` SVG; centrez la zone de lecture sur les formulaires.
- Les fichiers de logo avec texte utilisent des balises SVG `<text>` et peuvent nécessiter une substitution de police dans Figma.
- Les motifs zellige sont vectoriels. Leur répétition parfaite en `background-repeat` peut demander l'ajustement de la grille.
- Les scores de similarité sont des exemples visuels; l'application doit injecter les scores CBIR réels.
