# Argentine à 9

Outil collaboratif pour préparer un voyage en Argentine en février 2027 : 51 destinations, 159 photos créditées, 12 circuits documentés, neuf profils, synthèse des envies, grande carte et carnet imprimable.

## Application en ligne

Next.js 16, Neon Postgres et Vercel. Un lien privé commun ouvre le voyage ; chacun sélectionne son prénom. Toute personne qui possède ce lien peut modifier les profils et la préparation commune. Aucun compte voyageur.

Les routes serveur `/api/voyages/[slug]` lisent les réponses et enregistrent chaque vote ou préférence séparément. Les versions empêchent les écrasements silencieux. La synthèse se recharge toutes les dix secondes lorsque la page est visible. Une panne réseau conserve les modifications en attente sur l’appareil ; un conflit demande de choisir entre la saisie locale et la réponse en ligne.

Le lien contient 192 bits aléatoires ; seul son SHA-256 est enregistré en base. Les réponses ne sont jamais incluses dans les fichiers statiques. Les API et pages du voyage ne sont pas mises en cache. `DATABASE_URL` reste côté serveur.

## Développement et vérification

```sh
npm ci
npm run dev
npm test
npm run typecheck
npm run build
```

Configurer `DATABASE_URL` dans `.env.local` et dans Vercel, sans exposer cette valeur au navigateur. `/apercu` est un aperçu avec profils fictifs et stockage local, disponible uniquement en développement et dans les déploiements Vercel Preview. Il renvoie 404 en production.

## Installation des données

Exécuter `db/argentine.sql` avec le propriétaire de la base dans la console Neon, ou `npm run db:migrate` avec une connexion d’administration. Migration additive : les anciennes tables sont conservées. Le script accorde uniquement les droits sur les nouvelles tables et fonctions au rôle `authenticator` utilisé par la connexion existante. Les fonctions utilisent les droits de l’appelant.

Importer une sauvegarde privée une seule fois :

```sh
npm run db:seed -- /chemin/prive/sauvegarde.json argentine-2027
```

Le script n’écrase jamais un voyage déjà importé. Il écrit le lien dans `.private/argentine-2027.json`, exclu de Git. Ne jamais publier ce fichier, la sauvegarde personnelle ni les variables d’environnement. L’import n’est jamais exécuté pendant le build ou au démarrage du site.

## Sources et HTML autonome

Les données éditoriales sont dans `data/argentine/base.json` et `enrichment.json`. Le code de l’interface et du moteur est dans `src/argentine/`. Les photographies sont sous `public/photos/`, avec crédits et licences dans les manifestes. `npm run build:catalog` génère le catalogue, les scripts publics et `argentine-2027.html` depuis ces mêmes sources.

Le HTML autonome reste utilisable hors connexion, avec export/import JSON version 2 (importe aussi la version 1). Ses réponses sont locales ; celles du site en ligne sont partagées. Un export en ligne peut être importé dans le HTML et réciproquement. En ligne, une restauration JSON remplace la préparation commune après aperçu et confirmation, avec contrôle de version.

Les circuits sont composés pour le groupe à partir de sources touristiques officielles et de trajets OSRM documentés. Aucun service d’IA, de réservation ou de calcul routier payant. Les nouvelles destinations ne sont utilisées que lorsqu’une liaison est documentée. Les horaires non vérifiés restent signalés comme estimés.

## Publication

Le dépôt conserve la version précédente dans son historique. Vercel construit la branche de travail en Preview ; la production provient de `main`. Vérifier la migration, la reprise de la sauvegarde et les écritures concurrentes sur Neon avant de fusionner. Conserver la protection Vercel des prévisualisations ; la production doit être accessible sans compte Vercel pour les voyageurs.

## Comparer puis trancher

Dans « Explorer », le filtre « Note moyenne du groupe » conserve les lieux strictement au-dessus de 3, 4 ou 4,5/5, ceux à 5/5, ou ceux sans avis. Il s’applique à la grille, aux points et à la liste de la grande carte. Les couleurs indiquent une moyenne supérieure à 4 (vert), supérieure à 3 et jusqu’à 4 (ocre), de 3 ou moins (terracotta), ou l’absence d’avis (gris). Chaque lieu affiche le nombre de répondants ; les absences ne comptent jamais comme zéro. Le tri par meilleures notes départage les égalités par le nombre d’avis. Ces filtres de consultation restent propres à l’appareil et ne modifient pas les propositions de circuits.

« Nos voyages » classe des variantes régionales selon les votes du groupe : priorité aux lieux dont la moyenne est strictement supérieure à 4/5 avec au moins quatre avis. Les seuils, destinations imposées/exclues, transports, hébergement, véhicules, marge et plafond sont réglables. Les 12 circuits historiques restent accessibles.

Chaque proposition sur mesure et chaque finaliste présente directement son parcours sur une carte en haut à droite. Cliquer sur la carte ouvre la vue agrandie ; les couleurs distinguent voiture, avion, bus et excursions. Les tracés restent schématiques. Les photos des lieux effectivement prévus défilent toutes les six secondes, avec flèches, pause et crédits. Le défilement s’arrête pendant la consultation d’une fiche, au survol ou au focus clavier, et respecte la préférence de réduction des animations.

Le programme distingue les liaisons entre étapes des déplacements locaux, même lorsqu’une excursion dure plusieurs heures. « Où pose-t-on les valises ? » regroupe les nuits consécutives par base ; le calendrier indique ensuite « Même base » et le numéro de la nuit dans ce séjour. Ces repères figurent aussi dans le carnet imprimable et s’appliquent aux finalistes déjà enregistrés, sans changer leurs horaires ni leur budget.

Les dates de référence sont du 3 au 17 février 2027 sur place (14 nuits), retour à Paris le 18. Le moteur cumule la conduite par jour, ajoute les pauses, impose Buenos Aires la veille du départ et compte chaque nuit une seule fois. Un bus arrivant au milieu de la nuit ajoute une chambre d’accueil au budget, ainsi qu’une matinée de récupération. Les horaires de février ne sont pas garantis. Pour Realicó, les variantes prévoient deux nuits et un logement payant pour neuf, sauf réglage explicite.

Le budget affiche une fourchette, le montant central par personne et pour neuf, les unités et sources de chaque poste, la marge et les dépenses inconnues. Ce sont des budgets de préparation, pas des offres disponibles pour neuf : vols avec provision bagages, logement, repas, activités, véhicules, carburant et transferts. Les frais non connus restent « À chiffrer ». Un devis saisi remplace le total de la ligne pour le groupe. Les entrées obligatoires sont séparées des prestations non chiffrées ; un devis d’activité doit couvrir la prestation complète. Les logements pour neuf utilisent des repères régionaux sans inventaire de disponibilité. Les vols internationaux réservés sont exclus.

« On tranche » conserve au maximum trois programmes figés avec calendrier, budget et hypothèses. Chaque participant indique son préféré, les voyages acceptables ou un blocage. Modifier un finaliste crée une nouvelle version ; chacun doit reconfirmer son avis. Le bouton « Retenir ce voyage » remplit le carnet avec cette version précise, sans supprimer les autres finalistes.

### Migration de cette version

Avant déploiement, exécuter `db/argentine-v2.sql` avec le propriétaire de la base (ou `node scripts/argentine-db.cjs migrate-v2` avec une connexion d’administration). Cette extension ajoute une table et deux fonctions ; elle ne réimporte aucune sauvegarde et ne supprime aucune réponse. Sauvegarder d’abord l’état actuel. Les votes anciens restent compatibles ; les onglets anciens doivent être rechargés avant de modifier le programme ou de restaurer un JSON.

Les données de transport et de budget se trouvent dans `mobility.json` et `pricing.json`. Les tests couvrent les contraintes de calendrier, unités et inconnus budgétaires, l’import v1/v2, les réponses concurrentes, les coupures réseau et l’invalidation des avis sur un finaliste modifié.
