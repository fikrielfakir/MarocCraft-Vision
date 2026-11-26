# MarocCraft Vision — Mobile UI References & Original Assets

This pack contains **18 independently recreated high-resolution mobile UI screen references**, not crops from the previous design-board image.

## Folders

- `screens/`: 18 individual 780×1688 PNG mobile reference screens.
- `product_assets/svg/`: original scalable vector illustrations for 9 craft product types.
- `product_assets/png/`: corresponding independent 1024×1024 PNG assets.
- `brand/`: app icon, Moroccan geometric motif (SVG and PNG).
- `source/`: visual HTML/CSS source per mobile reference screen, for layout inspection.
- `design_tokens_and_screens.json`: palette, typography and screen manifest.

## Claude implementation instructions

1. Implement a real mobile application in React Native + Expo + TypeScript, using NativeWind or StyleSheet.
2. Copy `product_assets/png` into `assets/products` and `brand` icons into `assets/brand`.
3. Treat each screen image as a **design reference only**. Recreate it using accessible UI components; NEVER insert a full screen image as the app interface.
4. Colors: Atlas Green `#182F30`, Terracotta `#B96344`, Sand `#E7C89A`, Brass `#C69C53`, Ivory `#F6F1E9`.
5. Navigation: Accueil / Explorer / Scanner / Artisans / Profil. Other screens are pushed onto the appropriate stack.
6. Connect the app to Django REST endpoints according to the CBIR project specification. Use a mock API only while developing.
7. Design for 390×844 dp, support safe areas, text scaling, 44px minimum targets, French copy.
8. All product images are original **illustrations**, not photography or training data for real CBIR; they are UI prototype assets.
9. All UI names, prices and laboratory metrics are demo examples; replace them with backend data.
10. The HTML files are visual layout references, not production React Native code.

## Screen mapping
- 01: splash
- 02: onboarding
- 03: accueil
- 04: recherche_initiale
- 05: recherche_image_choisie
- 06: analyse_en_cours
- 07: resultats
- 08: filtres
- 09: aucun_resultat
- 10: fiche_produit
- 11: explorer_catalogue
- 12: artisans
- 13: profil_artisan
- 14: favoris
- 15: profil_parametres
- 16: admin_dashboard
- 17: formulaire_produit
- 18: laboratoire_ia
