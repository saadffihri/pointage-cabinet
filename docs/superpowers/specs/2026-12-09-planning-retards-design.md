# Planning, retards, absences et heures supplémentaires — description

Demande du clinicien du 09/12/2026, approuvée le même jour.

## Pourquoi
À la fin d'une période, le responsable veut un tableau par assistante : retards, plages d'absence et heures supplémentaires, calculés d'après les pointages et le planning du cabinet.

## Planning du cabinet
- Onglet « Planning » de l'espace responsable : pour chaque jour de la semaine, zéro, une ou deux plages (début – fin), modifiables.
- Valeurs de départ : lundi à jeudi 9:00 – 17:00 ; vendredi 9:00 – 12:30 et 14:00 – 18:30 ; samedi 9:00 – 13:30 ; dimanche fermé.
- Chaque personne suit ces horaires les jours cochés dans sa fiche (« Personnel »). Pas d'horaires propres à une personne (plus tard si besoin).
- Une tolérance en minutes (0 par défaut), réglable dans le même onglet : un retard ou une absence partielle de cette durée ou moins n'est pas compté.
- Un changement de planning vaut aussi pour le calcul des périodes passées.

## Règles (jour prévu pour la personne, hors congé et fermeture)
- **Retard** : début d'une plage manqué alors que la personne arrive plus tard dans cette plage. Durée = arrivée − début de la plage. Vendredi : un retour après 14:00 est un retard.
- **Absence** : toute autre partie d'une plage où la personne n'est pas là, donnée comme une plage horaire : sortie à 13:00 un lundi → « 13:00 – 17:00 » ; sortie à 16:00 le vendredi → « 16:00 – 18:30 » ; pas de retour le vendredi après-midi → « 14:00 – 18:30 » ; aucun pointage de la journée → « journée ».
- **Heures supplémentaires** (choix B) : seulement le temps de présence après la fin de la dernière plage du jour. Une journée travaillée non prévue (jour non coché, dimanche, congé, fermeture) compte entièrement en heures supplémentaires. Une arrivée en avance ne compte pas.
- Une arrivée sans sortie (« sortie manquante » ou journée en cours) : la personne est comptée présente jusqu'à la fin de la journée prévue, sans heure supplémentaire.
- Aujourd'hui : seul ce qui est déjà passé compte ; une absence encore ouverte (personne sortie, plage pas finie) n'est pas encore donnée.
- Retards et heures supplémentaires ne se compensent pas.

## Écrans et export
- Onglet « Retards et heures sup. » : mêmes choix de période que l'historique (cette semaine, semaine dernière, ce mois, mois dernier, dates libres). Résumé par personne : nombre et durée des retards, absences (journées + heures), heures supplémentaires ; puis le détail des jours concernés.
- Export (fichier de la semaine et « Exporter cette période ») : colonnes ajoutées « Retard », « Absence », « Heures sup. », et dans la ligne de total de chaque personne.
- Sauvegarde : le planning et la tolérance en font partie ; une ancienne sauvegarde sans planning reçoit le planning de départ.

## Approches
Une seule raisonnable : planning du cabinet + jours de chaque personne déjà existants. Écartées : horaires par personne (plus de saisie, non demandé) ; seuils « demi-journée » (le clinicien préfère la plage d'absence exacte).
