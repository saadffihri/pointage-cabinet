# Pointage du cabinet

Application de pointage pour tablette : chaque employé touche son nom en arrivant et en partant ; les absences sont notées après l'heure de fermeture ; l'historique, les corrections et l'export se font dans l'espace responsable (roue ⚙, mot de passe).

Les pointages restent **uniquement dans la tablette**. Rien n'est envoyé ailleurs, sauf le fichier de la semaine que le responsable envoie lui-même.

## Installer sur la tablette
L'application doit être ouverte une fois depuis une adresse web (https) : seul le programme y est, jamais les données. Ensuite elle fonctionne sans Internet.

- **iPad** : ouvrir l'adresse dans Safari → bouton Partager → « Sur l'écran d'accueil ».
- **Android** : ouvrir l'adresse dans Chrome → menu ⋮ → « Installer l'application » (ou « Ajouter à l'écran d'accueil »).

Puis ouvrir l'application depuis son icône « Pointage ». Au premier lancement : choisir le mot de passe du responsable, puis ajouter le personnel (onglet « Personnel »).

Conseils : laisser la tablette branchée, désactiver la mise en veille automatique, utiliser l'accès guidé (iPad) ou l'épinglage d'application (Android) pour que le personnel reste dans l'application.

## Chaque semaine
Le jour de l'export (vendredi par défaut), après l'heure de fermeture, un bandeau orange apparaît : le toucher, choisir la messagerie, envoyer. Le fichier (`.csv`) s'ouvre dans Excel. Le bandeau reste tant que l'envoi n'est pas fait.

## Planning, retards, absences, heures supplémentaires
- Onglet « Planning » : horaires du cabinet pour chaque jour (une plage, ou deux avec la coupure du midi) et tolérance en minutes. Au départ : lundi à jeudi 9:00–17:00, vendredi 9:00–12:30 et 14:00–18:30, samedi 9:00–13:30. Chaque personne suit ces horaires les jours cochés dans sa fiche.
- Onglet « Retards et heures sup. » : pour la période choisie, retards (arrivée après le début d'une plage), absences données en plage horaire (« 13:00–17:00 », ou « journée »), heures supplémentaires (temps passé après la fin de la journée prévue ; toute une journée travaillée non prévue).
- Le fichier Excel contient aussi ces trois colonnes.
- Messages au pointage : « Bonjour … ! Bonne journée ! » ; en retard (écran orange, 5 s) : retard de ce pointage et, depuis le 1er du mois, nombre de retards et de jours avec une absence ; au départ « Merci pour votre journée … ! », « Bon appétit … ! » à la pause, « Sortie anticipée : 45 min avant 17:00 » (écran orange) si elle part avant l'heure. Rien n'est affiché en permanence sous les noms.

## Sauvegarde
Réglages → « Télécharger une sauvegarde » de temps en temps, et la ranger ailleurs. Si la tablette est perdue ou réinitialisée, « Restaurer une sauvegarde » sur la nouvelle tablette remet tout (mot de passe compris).

**Mot de passe oublié** : il n'y a aucun moyen de le retrouver ; la seule issue est de tout effacer, puis de restaurer une sauvegarde.

## Pour Claude (maintenance)
- Essais du calcul : `node --test tests`
- Aperçu local : `node serveur.js` → http://localhost:8770
- Après toute modification d'un fichier de l'application : changer `VERSION` dans `sw.js`, sinon la tablette garde l'ancienne version.
- Icônes : `node outils/icones.js`
