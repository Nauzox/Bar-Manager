# BAR MANAGER

Application de gestion des ventes du bar, déployée sur GitHub Pages.

## Connexion
- Barmans : Nom + Prénom + Matricule (sans e-mail ni mot de passe).
- Administrateur : conserve son e-mail et son mot de passe Supabase.
- Les barmans voient leurs propres ventes ; l'administrateur voit l'ensemble.

## Configuration à effectuer une seule fois

1. Dans Supabase > Authentication > Sign In / Providers, active **Anonymous sign-ins**.
2. Dans Supabase > SQL Editor, exécute `supabase/migration_barman_login.sql`.
3. Déploie la fonction Edge `barman-access` depuis le dossier `supabase/functions/barman-access`.
   - Avec Supabase CLI : `supabase functions deploy barman-access`
   - Vérifie que les secrets standards `SUPABASE_URL`, `SUPABASE_ANON_KEY` et `SUPABASE_SERVICE_ROLE_KEY` sont configurés côté Edge Function. Supabase les fournit normalement automatiquement ; si besoin, configure le secret service role dans les secrets du projet.
   - **La clé service_role ne doit jamais être ajoutée dans index.html ni publiée sur GitHub.**
4. Dans GitHub, remplace les fichiers du dépôt par ceux de cette archive et active/attends GitHub Pages.

## Ajouter un barman
Depuis Administration > Personnel, l'administrateur saisit Nom, Prénom et Matricule. Le compte est immédiatement actif. Il communique ces trois informations au barman.

## Clés intégrées au site
L'URL Supabase et la clé `sb_publishable_...` sont intégrées dans `index.html`. Cette clé est publique par conception. Ne jamais intégrer une clé `service_role` ou une clé secrète.

## Important
- Le matricule n'est pas un secret fort : une personne qui le connaît peut se faire passer pour le barman. Utilise des matricules non évidents et limite leur diffusion.
- Une limitation des tentatives est appliquée par adresse IP dans la fonction Edge.
- Les anciens profils barman créés avec e-mail/mot de passe ne possèdent pas automatiquement de matricule. Il faudra leur attribuer un matricule/hash depuis une procédure d'administration ou créer de nouveaux comptes barman avec le nouvel écran.
- Fais une sauvegarde de la base avant toute migration. La migration ne supprime pas les ventes ni les produits, mais elle modifie les règles d'accès.
