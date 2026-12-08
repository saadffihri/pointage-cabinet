/* Pointage du cabinet — calcul pur (aucun accès à l'écran ni au stockage).
   Utilisé par la page (window.CALC) et par les essais sous node. */
(function (racine) {
  'use strict';

  const deux = (n) => String(n).padStart(2, '0');

  function jourISO(date) {
    return date.getFullYear() + '-' + deux(date.getMonth() + 1) + '-' + deux(date.getDate());
  }
  function heureDe(date) { return deux(date.getHours()) + ':' + deux(date.getMinutes()); }
  // Date locale à midi : aucun souci de changement d'heure en ajoutant des jours.
  function versDate(iso) { const [a, m, j] = iso.split('-').map(Number); return new Date(a, m - 1, j, 12); }
  function ajouterJours(iso, n) { const d = versDate(iso); d.setDate(d.getDate() + n); return jourISO(d); }
  function versMinutes(hhmm) { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; }
  function dateFr(iso) { const [a, m, j] = iso.split('-'); return j + '/' + m + '/' + a; }
  function dureeTexte(min) { return Math.floor(min / 60) + ':' + deux(min % 60); }

  function trier(liste) {
    return liste.filter((p) => !p.supprime)
      .sort((a, b) => (a.heure < b.heure ? -1 : a.heure > b.heure ? 1 : (a.t || 0) - (b.t || 0)));
  }

  function prochainType(duJour) {
    const l = trier(duJour);
    return l.length && l[l.length - 1].type === 'arrivee' ? 'sortie' : 'arrivee';
  }

  function doublon(duJour, maintenantMs) {
    return duJour.some((p) => !p.supprime && typeof p.t === 'number' && Math.abs(maintenantMs - p.t) < 60000);
  }

  // Paires arrivée → sortie ; une arrivée sans sortie ne compte pas.
  function minutes(duJour) {
    let total = 0, debut = null;
    for (const p of trier(duJour)) {
      if (p.type === 'arrivee') debut = versMinutes(p.heure);
      else if (debut !== null) { total += Math.max(0, versMinutes(p.heure) - debut); debut = null; }
    }
    return total;
  }

  function dans(a, date) { return a.debut <= date && date <= a.fin; }

  function etatJour(p, date, pointages, absences, r, maintenant) {
    const duJour = trier(pointages.filter((x) => x.personneId === p.id && x.date === date));
    const aujourdHui = jourISO(maintenant);
    if (duJour.length) {
      const dernier = duJour[duJour.length - 1];
      const m = minutes(duJour);
      if (dernier.type === 'arrivee') {
        return { etat: date < aujourdHui ? 'sortie-manquante' : 'present', minutes: m, depuis: dernier.heure };
      }
      return { etat: 'parti', minutes: m, depuis: dernier.heure };
    }
    if (absences.some((a) => a.personneId === null && dans(a, date))) return { etat: 'ferme', minutes: 0 };
    if (absences.some((a) => a.personneId === p.id && dans(a, date))) return { etat: 'conge', minutes: 0 };
    if (!p.jours.includes(versDate(date).getDay())) return { etat: 'non-prevu', minutes: 0 };
    const passe = date < aujourdHui || (date === aujourdHui && heureDe(maintenant) >= r.fermeture);
    return { etat: passe ? 'absent' : 'pas-arrive', minutes: 0 };
  }

  function semaineDe(iso) {
    const jour = versDate(iso).getDay(); // 0 = dimanche
    const debut = ajouterJours(iso, -((jour + 6) % 7));
    return { debut, fin: ajouterJours(debut, 6) };
  }

  // Période à exporter, ou null. Le jour d'export (0 = dimanche … 6 = samedi), après la fermeture,
  // la période va du lendemain du dernier export jusqu'à ce jour d'export inclus : rien n'est perdu
  // (un samedi travaillé part avec l'export suivant), des semaines oubliées s'ajoutent à la période.
  function exportDu(r, maintenant) {
    const aujourdHui = jourISO(maintenant);
    const s = semaineDe(aujourdHui);
    let jourDu = ajouterJours(s.debut, (r.jourExport + 6) % 7);
    const atteint = aujourdHui > jourDu || (aujourdHui === jourDu && heureDe(maintenant) >= r.fermeture);
    if (!atteint) jourDu = ajouterJours(jourDu, -7);
    // Rien avant la mise en service (r.depuis) : on fait comme si la veille avait été exportée.
    const fait = r.dernierExport || (r.depuis ? ajouterJours(r.depuis, -1) : null);
    if (fait && fait >= jourDu) return null;
    const debut = fait ? ajouterJours(fait, 1) : semaineDe(jourDu).debut;
    return { debut, fin: jourDu };
  }

  const NOMS_ETAT = {
    present: 'présent', parti: 'présent', absent: 'absent', conge: 'congé', ferme: 'fermé',
    'sortie-manquante': 'sortie manquante', 'pas-arrive': '', 'non-prevu': '',
  };

  function champ(v) {
    const s = String(v);
    return /[;"\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  function csv(personnes, pointages, absences, r, debut, fin, maintenant) {
    const lignes = [['Date', 'Nom', 'Arrivée', 'Sortie', 'Durée', 'État']];
    for (const p of personnes) {
      const siens = pointages.filter((x) => x.personneId === p.id && !x.supprime && x.date >= debut && x.date <= fin);
      if (!p.actif && !siens.length) continue;
      let total = 0;
      for (let d = debut; d <= fin; d = ajouterJours(d, 1)) {
        const e = etatJour(p, d, siens, absences, r, maintenant);
        if (e.etat === 'non-prevu') continue;
        if (!p.actif && !siens.some((x) => x.date === d)) continue;
        const duJour = trier(siens.filter((x) => x.date === d));
        const arr = duJour.filter((x) => x.type === 'arrivee').map((x) => x.heure).join(' / ');
        const sor = duJour.filter((x) => x.type === 'sortie').map((x) => x.heure).join(' / ');
        total += e.minutes;
        let nomEtat = NOMS_ETAT[e.etat];
        if (e.etat === 'present') { // arrivée sans sortie : signalée une fois la fermeture passée
          const finie = d < jourISO(maintenant) || heureDe(maintenant) >= r.fermeture;
          nomEtat = finie ? 'sortie manquante' : 'en cours';
        }
        lignes.push([dateFr(d), p.nom, arr, sor, dureeTexte(e.minutes), nomEtat]);
      }
      lignes.push(['', p.nom + ' (total)', '', '', dureeTexte(total), '']);
    }
    return '﻿' + lignes.map((l) => l.map(champ).join(';')).join('\r\n') + '\r\n';
  }

  const CALC = {
    jourISO, heureDe, ajouterJours, dateFr, dureeTexte, prochainType, doublon, minutes,
    etatJour, semaineDe, exportDu, csv, NOMS_ETAT,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = CALC;
  else racine.CALC = CALC;
})(typeof window !== 'undefined' ? window : globalThis);
