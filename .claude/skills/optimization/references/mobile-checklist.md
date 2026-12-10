# Liste de contrôle mobile (WebView Android, S24 et entrée de gamme)

- [ ] Qualité Basse par défaut sur écran tactile (`IS_TOUCH`) ; descente automatique active.
- [ ] pixelRatio de 1 au plus en Basse (0,7 aujourd'hui) ; jamais `devicePixelRatio` brut (3 sur le S24, ce qui coûte 9 fois plus de pixels).
- [ ] Au plus 4 lumières dynamiques ; pas d'ombres temps réel en Basse.
- [ ] Textures en 512 px, sans format non supporté par la WebView.
- [ ] Pas d'allocation par image (Vector3 et Color temporaires réutilisés).
- [ ] Audio : contexte repris au premier toucher ; suspendu quand l'application passe en arrière-plan.
- [ ] Interface lisible à 360 px de hauteur (paysage) ; boutons tactiles d'au moins 44 px.
- [ ] Mesure réelle par l'auteur : installer l'APK, jouer 2 minutes au marché, relever les images/s (compteur prévu : `?debug=fps`, pas encore implémenté).
