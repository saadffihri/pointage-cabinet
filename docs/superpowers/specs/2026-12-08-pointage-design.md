# Pointage du cabinet — conception (08/12/2026)

## Intention
Le praticien veut suivre les heures d'arrivée et de départ du personnel de son cabinet, et les absences, sur une tablette posée à l'entrée. Il consulte les pointages sur la tablette et les exporte. La reconnaissance faciale a été écartée : la biométrie pour contrôler les horaires n'est pas admise en France, même avec le consentement du personnel.

## Buts
- L'employé touche son nom : la première fois, son arrivée est enregistrée avec l'heure ; la fois suivante, sa sortie. Plusieurs paires par jour sont permises (pause déjeuner).
- Une personne attendue ce jour-là sans aucun pointage est notée absente après l'heure de fermeture.
- Consultation sur la tablette : par jour, par personne, totaux par semaine et par mois.
- Export dans un fichier qui s'ouvre dans Excel, pour une période choisie.
- Export hebdomadaire en un geste : le jour choisi (vendredi par défaut), après la fermeture, un bandeau « Export de la semaine prêt » ; un appui ouvre la messagerie avec le fichier joint et l'adresse du praticien ; le bandeau reste tant que l'export n'est pas fait.

## Hors du projet
- Aucune biométrie, aucune photo.
- Pas de serveur, pas de compte, pas d'envoi d'e-mail automatique (refusé : service tiers, données du personnel en ligne).
- Pas de calcul de paie.

## Contraintes
- Fonctionne sans Internet une fois installée ; iPad et Android.
- Données gardées uniquement dans la tablette.
- Le programme (sans aucune donnée) doit être servi une fois depuis une adresse web pour être installé : mise en ligne seulement avec l'accord du praticien.
- Interface en français, grands boutons, lisible à distance.
- Dossier à part : `Documents\Pointage-cabinet`, aucun lien avec l'Atelier orthodontique.

## Façons de faire envisagées
1. **Page installable hors ligne (retenue)** : gratuite, rien en ligne sauf le programme, iPad et Android. Risque : perte de la tablette → rappel d'export hebdomadaire, sauvegarde complète et restauration.
2. Application de magasin (App Store / Play Store) : compte développeur payant, validation, sans gain pour l'usage.
3. Application en ligne avec serveur : données jamais perdues, mais hébergement, Internet permanent, données du personnel en ligne (RGPD).

Envoi de l'export : en un geste (retenu) plutôt qu'entièrement automatique par un service d'envoi en ligne.

## Décidé avec le praticien
- Écran du personnel : grille des noms, état de chacun (pas arrivé / arrivé à HH:MM / parti à HH:MM), confirmation en gros caractères quelques secondes ; double appui dans la même minute ignoré.
- Espace responsable protégé par mot de passe (roue en bas de l'écran) : personnel (ajout, retrait, jours de travail habituels), calendrier (fermetures, fériés, congés par personne), historique, corrections tracées, export, réglages (adresse e-mail, jour d'export, heure de fermeture, code à 4 chiffres par personne désactivé par défaut, sauvegarde et restauration).
- États d'une journée : présent, absent, congé, fermé, « sortie manquante » (arrivée sans sortie).

## Laissé au constructeur (choix de Claude)
- Une page HTML + manifeste + service worker ; données dans IndexedDB ; aucune bibliothèque extérieure.
- Export CSV (séparateur `;`, UTF-8 avec BOM) : s'ouvre dans Excel en français.
- Envoi : partage du système avec fichier joint quand la tablette le permet, sinon téléchargement du fichier puis messagerie ouverte avec l'adresse et l'objet remplis.
- Mot de passe responsable : demandé à la première ouverture, gardé sous forme d'empreinte.
- Hébergement gratuit du programme seul (à choisir avec le praticien au moment de l'installation).
