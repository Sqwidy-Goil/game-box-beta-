# Assets V2 (CC0) — format dans ce repo

Les fichiers binaires (GLB, JPG, HDR, BIN) sont stockes en base64 texte,
comme les autres assets de ce repo : `nom.ext.b64`, ou en morceaux
`nom.ext.b64.aa`, `.ab`, `.ac`... dans l'ordre alphabetique.

Pour recuperer un fichier : concatener les morceaux dans l'ordre, puis
decoder le base64. Exemple (Linux/macOS) :
  cat assets/animaux-animes/zebre-anime.glb.b64 | base64 -d > zebre-anime.glb
  cat assets/decor/acacia-savane.glb.b64.* | base64 -d > acacia-savane.glb

Voir CREDITS.md pour auteur/licence de chaque asset (tout CC0 1.0).
Le pack d'origine avec les fichiers binaires directs : v2-assets-pack.zip
