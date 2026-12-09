# Planning, retards, absences, heures sup. — plan

> Exécution : superpowers:executing-plans (inline). Cases `- [ ]`.

**Goal:** calculer et afficher retards, plages d'absence et heures supplémentaires d'après un planning du cabinet.
**Architecture:** calcul pur dans `calcul.js` (essais node), réglages dans `donnees.js`, deux onglets dans `app.js` / `index.html`, colonnes ajoutées à l'export.
**Spec:** `docs/superpowers/specs/2026-12-09-planning-retards-design.md`

## Global Constraints
- Planning de départ : `[[], [['09:00','17:00']] ×4 (lun–jeu), [['09:00','12:30'],['14:00','18:30']] (ven), [['09:00','13:30']] (sam)]`, indexé par `getDay()` (0 = dimanche).
- Tolérance par défaut 0 minute ; écart ≤ tolérance non compté.
- Textes en français, sans jargon. `VERSION` de `sw.js` passée à `pointage-v3`.

## Review Focus
1. Journée en cours (aujourd'hui) : aucune absence ni retard inventé pour le futur ou une plage en cours.
2. Arrivée sans sortie : pas d'absence ni d'heure sup. fabriquée.
3. Pointages dans le désordre ou à l'heure pile du début / de la fin.
4. Ancienne sauvegarde sans planning, planning invalide dans une sauvegarde.
5. Jour non prévu travaillé (dimanche, congé) : tout en heures sup., aucun retard.

### Task 1 : calcul
**Files:** `calcul.js`, `tests/test-calcul.js`
**Produces:**
- `PLANNING_DEFAUT` (tableau de 7).
- `plagesDu(p, date, absences, r) → [[debut, fin]…]` (vide si jour non coché, congé ou fermeture).
- `ecartsJour(duJour, plages, tolerance, jusqua) → { retard, retards:[{debut, arrivee, minutes}], absences:[[a,b]…], absenceMin, journee, sup }` ; `jusqua` = minute du jour actuelle pour aujourd'hui, `null` pour un jour passé.
- `bilanJour(p, date, pointages, absences, r, maintenant)` = `etatJour` + `ecartsJour` ; `journee: true` si état `absent`.
- `absenceTexte(e)`, `csv` avec colonnes Retard / Absence / Heures sup. et totaux, `verifierSauvegarde` qui contrôle `planning` et `tolerance` s'ils sont là.
**Essais (écrits d'abord) :** lundi à l'heure ; retard 9:10 ; sortie 13:00 → absence 13:00–17:00 ; vendredi sans retour → 14:00–18:30 ; vendredi retour 14:20 → retard 20 ; sortie 16:00 vendredi → 16:00–18:30 ; départ 17:45 → sup 45 ; arrivée 8:30 → sup 0 ; dimanche travaillé → tout sup ; tolérance 5 : 9:04 rien, 9:06 retard 6 ; aujourd'hui 11:00 personne sortie à 10:00 → aucune absence ; arrivée sans sortie → rien ; journée absente → `journee` ; ancienne sauvegarde acceptée, planning faux refusé ; CSV avec les nouvelles colonnes.
Commande : `node --test tests` → tout passe.

### Task 2 : écrans
**Files:** `donnees.js` (défauts `planning`, `tolerance`), `index.html` (onglets « Planning », « Retards et heures sup. »), `app.js` (`vuePlanning`, `vueEcarts`, branchements), `style.css` si besoin.
Vérification : aperçu local, planning modifié puis enregistré, tableau d'une semaine fabriquée (pointages ajoutés par l'historique ou par `DONNEES`), export téléchargé lisible.

### Task 3 : finitions
`sw.js` `pointage-v3`, `LISEZMOI.md`, relecture indépendante, corrections, commit.
