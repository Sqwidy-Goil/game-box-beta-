# Rodeo Brainrot — Savane Italienne (Bêta)

Jeu web 3D inspiré de **Rodeo Stampede**, avec les **Italian Brainrot** comme montures,
dans une savane au coucher du soleil. Jouable en vertical sur iPhone et au clavier/souris sur desktop.

## Jouer

En ligne : GitHub Pages du dépôt.
Sur iPhone : ouvrir dans Safari → Partager → « Sur l'écran d'accueil » (mode app plein écran, PWA offline).

## Contrôles

- **Maintenir + glisser** : diriger la monture
- **Relâcher** : sauter
- **Maintenir en l'air** : le lasso vise l'animal doré à portée
- **Relâcher en l'air** : enfourcher la cible
- Desktop : flèches / A-D pour diriger, Espace = maintenir/relâcher, Échap = pause

## Mécaniques (bêta)

- 6 montures brainrot (Tralalero Tralala, Bombardiro Crocodilo, Tung Tung Tung Sahur,
  Cappuccino Assassino, Ballerina Cappuccina, Brr Brr Patapim), chacune avec vitesse,
  portée de lasso et jauge de colère propres.
- Colère pleine = éjection : il faut attraper une nouvelle monture en l'air.
- Obstacles (rochers, termitières, buissons), pièces, score = distance + pièces × 25,
  record sauvegardé localement.
- Son procédural (WebAudio) : ambiance savane, galops, lasso, furie, crash — bouton mute en haut.

## Technique

- Three.js r169 (vendorisé, aucune dépendance CDN), modèles 3D procéduraux low-poly.
- Une seule boucle RAF, pools d'objets recyclés, ombres ciblées, DPR plafonné à 2.
- PWA : manifest + service worker (cache offline), icônes Apple.
- La version « application signée iPhone » nécessitera un wrapper Capacitor/Xcode
  et un compte Apple Developer (non inclus dans cette bêta web).

## Développement

Servir le dossier avec n'importe quel serveur statique, ex. `npx serve .`.