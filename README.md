# Brainrot Run — prototype 3D

Petit runner 3D original, conçu pour Safari sur iPhone et pour les navigateurs de bureau.

## Jouer

- **Sur iPhone/iPad :** maintiens le doigt sur le jeu et glisse à gauche/droite pour diriger. Relâche pour bondir, puis retouche l'écran pour attraper une autre créature.
- **Sur ordinateur :** clique/maintiens et déplace la souris pour diriger. Relâche pour bondir, puis reclique pour attraper. Les flèches ou A/D permettent aussi de diriger ; Espace permet de bondir/attraper.
- Évite les arbres, rochers, cristaux et barrières.
- Change de Brainrot avant que la jauge de colère de ta monture soit pleine.
- Utilise les boutons **SON** et **PAUSE** pendant une partie. La musique est une composition chiptune originale générée directement dans le navigateur, avec effets de saut, capture, alerte et collision.

## Mise en ligne sur GitHub Pages

1. Crée un dépôt GitHub.
2. Ajoute **tous** les fichiers de ce dossier à la racine du dépôt (`index.html`, `style.css`, `main.js`, `models.js`).
3. Dans **Settings → Pages**, choisis la branche principale et le dossier `/ (root)`.
4. Ouvre l'adresse GitHub Pages fournie.

Le prototype charge Three.js depuis jsDelivr : une connexion Internet est nécessaire au premier chargement et pendant le jeu.

## Fichiers

- `index.html` : structure et HUD minimal.
- `style.css` : présentation responsive mobile.
- `main.js` : boucle de jeu, caméra, déplacements, collisions, commandes tactiles/clavier.
- `models.js` : modèles 3D procéduraux des quatre Brainrots et des obstacles.
- `audio.js` : musique originale et effets sonores synthétisés avec Web Audio.

Les personnages et décors sont assemblés en géométrie 3D dans le code. Aucune image de personnage ni aucun modèle du jeu Rodeo Stampede n'est réutilisé.

## Limites de cette première version

C'est un prototype jouable : il n'inclut pas encore de zoo, boutique, progression sauvegardée ni IPA natif. La musique et les effets sonores sont désormais inclus. Un IPA demanderait un projet iOS natif et une compilation/signature séparées ; GitHub Pages est la voie directe pour tester cette version sur iPhone.
