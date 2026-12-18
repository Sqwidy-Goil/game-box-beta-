# Rodéo Réaliste — Savane

Petit jeu type Rodeo Stampede, modèles 3D construits par nous :
- Animaux procéduraux détaillés (zèbre, girafe, éléphant, lion, buffle, rhinocéros, autruche, crocodile) : géométrie organique subdivisée, textures peintes sur canvas (rayures, taches, peau ridée, fourrure, écailles), yeux brillants, articulations animées.
- Modèles Sculta (Rust) dans `modeles-sculta/` : rocher, acacia, pièce dorée B — scripts `.sculta`, exports `.glb`/`.stl`, aperçus `.png`, chargés dans le jeu.
- Cavalier cowboy animé : tient/balance, saut, lasso, atterrissage avec réaction de l'animal, éjection, chute.
- Monde comme le vrai jeu : couloir à hauts murs en gradins stratifiés, génération procédurale par chunks déterministes, rivières horizontales (eau qui ralentit, crocodile boosté, éclaboussures), rocher géant central indestructible ou paires de rochers décalés, densité croissante, savane qui s'assombrit à 1000 m puis 2000 m, espèces par distance (girafe/lion après 1000 m, rhinocéros/crocodile après 2000 m).
- Rendu épuré : soleil bas doré, ombres longues douces, ciel dégradé, brouillard atmosphérique, herbe fine sèche assortie au sol animée au vent, acacias olive volumétriques, kopjes, poussière discrète, oiseaux lointains. Qualité auto iPhone (pixelRatio, ombres, densité herbe) et pool d'animaux anti-saccades.
- Caméra comme le vrai : haute derrière, cavalier dans le tiers bas, loin devant visible, léger décalage à droite, recul au saut, FOV qui s'ouvre avec la vitesse.
- Sons synthétisés en WebAudio (sabots, saut, lasso, pièce, éjection, chute).
- Physique calibrée : gravité finie (arc de saut ~0,82 s), direction relative au point d'appui du doigt (deadzone + courbe), aim assist lasso (cercle = vraie zone, cible surlignée, magnétisme doux), cavalier ancré sur le dos de chaque espèce.
- Zoo complet : capture au lasso → dressage en tenant sur le dos (jauge cœur) → enclos par espèce (niveaux, raretés Commun/Rare/Épique/Légendaire), visiteurs qui rapportent des pièces (plafond hors-ligne 8 h), visite 3D du zoo (8 enclos, caméra orbite tactile), 9 missions, boutique (lasso / colère / aimant à pièces), persistance `localStorage`.
- Perf iPhone : 12 animaux max en course, LOD (ombre > 55 m, détails > 42 m, masqué > 90 m), qualité auto (pixelRatio ≤ 1,5, ombres, herbe), pool d'animaux.

## Jouer
Servir le dossier en HTTP local puis ouvrir `index.html` :
`python3 -m http.server 8765` dans ce dossier, puis http://127.0.0.1:8765/
(Three.js est en local dans `lib/`, aucun CDN nécessaire ; les modules ES exigent HTTP, pas file://.)

Contrôles : tenir = rester monté, glisser = diriger, relâcher = sauter,
re-tenir quand le cercle lasso est sur un animal = monter dessus.
Clavier : flèches/A,D diriger, Espace tenir/relâcher, P pause.
Solo, pas de revive, HUD minimal (menu, pause, pièces), colère en points au-dessus de l'animal.

Modes test : `?test=ride|jump|over|pause|gallery`, `?test=ride&dist=1500` (zone lointaine), `?zoo=visit|full` (visite zoo, `full` = démo non persistée), `?fps=1`, `?low=1`.
Tests d'intégration : `node tests/test-integration.mjs` (74 vérifications ancrages/zones/raretés/IDs).
