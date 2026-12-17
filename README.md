# BAR MANAGER — prêt à publier

Cette version est une application web responsive avec mode installable (PWA), authentification Supabase, demandes d'inscription à valider, profils barman/admin, ventes partagées, produits et ardoise.

## Publication en ligne (sans coder)

1. Crée un projet sur https://supabase.com
2. Dans Supabase → SQL Editor, exécute tout le fichier `supabase/schema.sql`.
3. Dans Authentication → URL Configuration, ajoute l'URL de ton site une fois publiée.
4. Dans Project Settings → API, copie Project URL et la clé `anon`/publishable.
5. Ouvre `index.html` après avoir renseigné ces deux valeurs dans le panneau de configuration. Pour un lien public, publie le dossier sur un hébergeur statique HTTPS comme Netlify ou Cloudflare Pages.
6. Inscris-toi avec ton adresse personnelle. Puis dans SQL Editor, exécute :
   `update public.profiles set role='admin', approved=true where email='TON-EMAIL';`
7. Les autres personnes peuvent alors ouvrir le lien, créer un compte et attendre ton approbation.

## Déploiement Netlify

- Décompresse le ZIP.
- Glisse-dépose le dossier contenant `index.html`, `manifest.webmanifest` et `sw.js` dans Netlify Drop (https://app.netlify.com/drop).
- Ajoute l'URL du site dans Supabase → Authentication → URL Configuration.
- Ouvre ton URL, renseigne l'URL Supabase et la clé publique.
- Partage cette URL avec tes barmans.

## Sécurité

- N'utilise jamais la clé `service_role` dans le navigateur. Seule la clé publique anon/publishable est prévue.
- Les règles RLS du schéma limitent les ventes aux ventes du barman connecté et réservent l'administration aux admins.
- Les demandes sont créées avec `approved=false`.
- Vérifie les politiques RLS avant usage en production et active la confirmation d'adresse email.
- Cette première livraison est un socle fonctionnel. Pour une exploitation commerciale, il faut compléter notamment les rapports avancés, l'édition sécurisée des ventes, la gestion fine des permissions d'ardoise et des tests de charge.

## Limites de cette livraison

Le lien public n'est pas encore créé : il faut publier le dossier sur un hébergeur et connecter ton propre projet Supabase. Le site ne conserve pas les données dans le navigateur : elles sont partagées via Supabase.
