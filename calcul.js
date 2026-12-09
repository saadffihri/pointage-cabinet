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

  // ---------- Planning, retards, absences, heures supplémentaires ----------
  // Indexé par getDay() : 0 = dimanche … 6 = samedi. Une ou deux plages [début, fin] par jour.
  const PLANNING_DEFAUT = [
    [], [['09:00', '17:00']], [['09:00', '17:00']], [['09:00', '17:00']], [['09:00', '17:00']],
    [['09:00', '12:30'], ['14:00', '18:30']], [['09:00', '13:30']],
  ];
  const versHeure = (m) => deux(Math.floor(m / 60)) + ':' + deux(m % 60);

  // Plages prévues pour cette personne ce jour-là (aucune : jour non coché, congé, fermeture).
  function plagesDu(p, date, absences, r) {
    if (!p.jours.includes(versDate(date).getDay())) return [];
    if (absences.some((a) => (a.personneId === null || a.personneId === p.id) && dans(a, date))) return [];
    const planning = Array.isArray(r.planning) ? r.planning : PLANNING_DEFAUT;
    return planning[versDate(date).getDay()] || [];
  }

  // Écarts d'une journée. jusqua : minute actuelle si c'est aujourd'hui (rien après n'est jugé), sinon null.
  // Une arrivée sans sortie compte comme présente jusqu'à la fin de la journée prévue, sans heure sup.
  function ecartsJour(duJour, plages, tolerance, jusqua) {
    const tol = tolerance || 0;
    const fermes = [], ouvertes = [];
    let debut = null, orpheline = false;
    for (const x of trier(duJour)) {
      if (x.type === 'arrivee') { if (debut === null) debut = versMinutes(x.heure); }
      else if (debut !== null) { fermes.push([debut, versMinutes(x.heure)]); debut = null; }
      else orpheline = true; // sortie sans arrivée : arrivée oubliée, journée à vérifier
    }
    if (debut !== null) ouvertes.push(debut);
    const fin = plages.length ? versMinutes(plages[plages.length - 1][1]) : null;
    const presences = fermes.concat(ouvertes.map((a) => [a, Infinity]));
    const res = { retard: 0, retards: [], absences: [], absenceMin: 0, journee: false, sup: 0, arriveeManquante: orpheline };

    // Heures sup. : présence fermée après la fin de la dernière plage (toute la présence si rien n'est prévu).
    for (const [a, b] of fermes) res.sup += Math.max(0, b - Math.max(a, fin === null ? -Infinity : fin));
    if (fin === null || orpheline) return res; // arrivée manquante : ni retard ni absence jugés

    for (const [d0, f0] of plages) {
      const S = versMinutes(d0), F = versMinutes(f0);
      const dedans = presences.map(([a, b]) => [Math.max(a, S), Math.min(b, F)]).filter(([a, b]) => a < b)
        .sort((u, v) => u[0] - v[0]);
      // trous de la plage où la personne n'est pas là
      const trous = [];
      let curseur = S;
      for (const [a, b] of dedans) { if (a > curseur) trous.push([curseur, a]); curseur = Math.max(curseur, b); }
      if (curseur < F) trous.push([curseur, F]);
      for (const [a, b] of trous) {
        const fini = jusqua === null || jusqua === undefined || b <= jusqua;
        const revenue = dedans.some(([x]) => x >= b); // la personne est là après ce trou
        if (!fini && !revenue) continue; // sortie ou pas encore arrivée : peut encore venir
        if (b - a <= tol) continue;
        if (a === S && revenue) {
          res.retard += b - a;
          res.retards.push({ debut: d0, arrivee: versHeure(b), minutes: b - a });
        } else {
          res.absences.push([versHeure(a), versHeure(b)]);
          res.absenceMin += b - a;
        }
      }
    }
    return res;
  }

  // État du jour + écarts au planning. Journée sans aucun pointage alors qu'elle était prévue : « journée ».
  function bilanJour(p, date, pointages, absences, r, maintenant) {
    const e = etatJour(p, date, pointages, absences, r, maintenant);
    const duJour = pointages.filter((x) => x.personneId === p.id && x.date === date);
    const plages = plagesDu(p, date, absences, r);
    const aujourdHui = jourISO(maintenant);
    if (date > aujourdHui) return Object.assign({}, e, { retard: 0, retards: [], absences: [], absenceMin: 0, journee: false, sup: 0 });
    const jusqua = date === aujourdHui ? maintenant.getHours() * 60 + maintenant.getMinutes() : null;
    const ec = ecartsJour(duJour, plages, r.tolerance, jusqua);
    // Avant la mise en service de la tablette : aucune absence comptée.
    if (r.depuis && date < r.depuis && !duJour.some((x) => !x.supprime)) return Object.assign({}, e, ec, { etat: 'non-prevu', absences: [], absenceMin: 0, journee: false, retard: 0, retards: [] });
    // Aujourd'hui, journée prévue finie sans aucun pointage : journée d'absence sans attendre la fermeture.
    if (e.etat === 'pas-arrive' && plages.length && jusqua >= versMinutes(plages[plages.length - 1][1])) {
      ec.absences = []; ec.absenceMin = 0; ec.journee = true;
    }
    if (e.etat === 'absent') {
      if (!plages.length) return Object.assign({}, e, ec, { etat: 'non-prevu' }); // jour sans plage au planning
      ec.absences = []; ec.absenceMin = 0; ec.journee = true;
    }
    return Object.assign({}, e, ec);
  }

  // Rappel montré à la personne quand elle pointe : retard du jour et, depuis le 1er du mois, nombre de
  // retards et de journées avec une absence (aujourd'hui compris, seulement ce qui est déjà passé).
  function rappelMois(p, pointages, absences, r, maintenant) {
    const aujourdHui = jourISO(maintenant);
    const res = { retardJour: 0, retards: 0, absences: 0 };
    for (let d = aujourdHui.slice(0, 8) + '01'; d <= aujourdHui; d = ajouterJours(d, 1)) {
      const b = bilanJour(p, d, pointages, absences, r, maintenant);
      res.retards += b.retards.length;
      if (b.journee || b.absences.length) res.absences++;
      // retard de l'arrivée qui vient d'être pointée (pas celui du matin au retour de la pause)
      if (d === aujourdHui) res.retardJour = b.retards.filter((x) => x.arrivee === heureDe(maintenant)).reduce((t, x) => t + x.minutes, 0);
    }
    return res;
  }

  // ---------- Messages montrés à la personne quand elle pointe ----------
  function dureeParlee(min) {
    if (min < 60) return min + ' min';
    return Math.floor(min / 60) + ' h' + (min % 60 ? ' ' + deux(min % 60) : '');
  }
  const pluriel = (n, mot) => n + ' ' + mot + (n > 1 ? 's' : '');

  function messageArrivee(nom, heure, dejaSortie, rappel) {
    const titre = dejaSortie ? 'Bon retour, ' + nom + ' !' : 'Bonjour ' + nom + ' !';
    if (!rappel.retardJour) {
      return { titre, lignes: [versMinutes(heure) >= 13 * 60 ? 'Bon après-midi !' : 'Bonne journée !'], classe: '', duree: 3000 };
    }
    return { titre, lignes: [dureeParlee(rappel.retardJour) + ' de retard',
      'Ce mois-ci : ' + pluriel(rappel.retards, 'retard') + ' · ' + pluriel(rappel.absences, 'absence')], classe: 'en-retard', duree: 5000 };
  }

  function messageSortie(nom, heure, plages, tolerance) {
    const h = versMinutes(heure), tol = tolerance || 0;
    const auRevoir = () => ({ titre: 'Merci pour votre journée, ' + nom + ' !',
      lignes: [h >= 17 * 60 ? 'Bonne soirée !' : 'Bonne fin de journée !'], classe: 'sortie', duree: 3000 });
    const pause = { titre: 'Bon appétit, ' + nom + ' !', lignes: ["À tout à l'heure."], classe: 'sortie', duree: 3000 };
    if (!plages.length) return { titre: 'Merci, ' + nom + ' !', lignes: ['Bonne fin de journée !'], classe: 'sortie', duree: 3000 };
    const p = plages.map(([a, b]) => [versMinutes(a), versMinutes(b), b]);
    for (let i = 0; i < p.length; i++) {
      const [S, F, fTexte] = p[i];
      if (h > S && h < F) {
        if (F - h > tol) {
          return { titre: 'Au revoir ' + nom, lignes: ['Sortie anticipée : ' + dureeParlee(F - h) + ' avant ' + fTexte, 'Bonne fin de journée.'],
            classe: 'en-retard', duree: 5000 };
        }
        return i === p.length - 1 ? auRevoir() : pause;
      }
    }
    const fin = p[p.length - 1][1];
    if (h >= fin) return auRevoir();
    if (h >= p[0][1]) return pause; // entre deux plages
    return { titre: 'Au revoir ' + nom, lignes: ['Bonne journée.'], classe: 'sortie', duree: 3000 };
  }

  function absenceTexte(b) {
    if (b.arriveeManquante) return 'arrivée manquante';
    if (b.journee) return 'journée';
    return b.absences.map(([a, f]) => a + '–' + f).join(' / ');
  }
  function absenceTotal(jours, minutesAbs) {
    const h = minutesAbs ? dureeTexte(minutesAbs) : '';
    if (jours && h) return jours + ' j + ' + h;
    return jours ? jours + ' j' : h;
  }
  const dureeOuVide = (m) => (m ? dureeTexte(m) : '');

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
    const lignes = [['Date', 'Nom', 'Arrivée', 'Sortie', 'Durée', 'Retard', 'Absence', 'Heures sup.', 'État']];
    for (const p of personnes) {
      const siens = pointages.filter((x) => x.personneId === p.id && !x.supprime && x.date >= debut && x.date <= fin);
      if (!p.actif && !siens.length) continue;
      let total = 0, retard = 0, absJours = 0, absMin = 0, sup = 0;
      for (let d = debut; d <= fin; d = ajouterJours(d, 1)) {
        const e = bilanJour(p, d, siens, absences, r, maintenant);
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
        if (e.arriveeManquante) nomEtat = 'à vérifier';
        retard += e.retard; sup += e.sup; absMin += e.absenceMin; if (e.journee) absJours++;
        lignes.push([dateFr(d), p.nom, arr, sor, dureeTexte(e.minutes), dureeOuVide(e.retard), absenceTexte(e), dureeOuVide(e.sup), nomEtat]);
      }
      lignes.push(['', p.nom + ' (total)', '', '', dureeTexte(total), dureeOuVide(retard), absenceTotal(absJours, absMin), dureeOuVide(sup), '']);
    }
    return '﻿' + lignes.map((l) => l.map(champ).join(';')).join('\r\n') + '\r\n';
  }

  // Contrôle complet d'un fichier de sauvegarde avant de toucher aux données (lance une erreur sinon).
  function verifierSauvegarde(s) {
    const non = (pourquoi) => { throw new Error("Ce fichier n'est pas une sauvegarde valable du pointage (" + pourquoi + ')'); };
    const JOUR = /^\d{4}-\d\d-\d\d$/, HEURE = /^\d\d:\d\d$/;
    const texte = (v) => typeof v === 'string' && v.length > 0;
    if (!s || typeof s !== 'object' || s.version !== 1 || s.application !== 'pointage-cabinet') non('en-tête');
    for (const m of ['personnes', 'pointages', 'absences']) if (!Array.isArray(s[m])) non(m);
    for (const p of s.personnes) {
      if (!p || !texte(p.id) || typeof p.nom !== 'string' || !Array.isArray(p.jours) ||
        !p.jours.every((j) => Number.isInteger(j) && j >= 0 && j <= 6) ||
        !(p.code === null || p.code === undefined || /^\d{4}$/.test(p.code))) non('personne');
    }
    for (const x of s.pointages) {
      if (!x || !texte(x.id) || !texte(x.personneId) || !JOUR.test(x.date) || !HEURE.test(x.heure) ||
        (x.type !== 'arrivee' && x.type !== 'sortie')) non('pointage');
      const av = x.correction && x.correction.avant;
      if (av && !HEURE.test(av.heure)) non('pointage');
    }
    for (const a of s.absences) {
      if (!a || !texte(a.id) || !(a.personneId === null || texte(a.personneId)) || !JOUR.test(a.debut) || !JOUR.test(a.fin)) non('absence');
    }
    const r = s.reglages;
    if (!r || typeof r !== 'object' || !HEURE.test(r.fermeture) || !Number.isInteger(r.jourExport) ||
      r.jourExport < 0 || r.jourExport > 6 || !(r.dernierExport === null || JOUR.test(r.dernierExport)) ||
      !(r.depuis === null || r.depuis === undefined || JOUR.test(r.depuis))) non('réglages');
    if (r.planning !== undefined && !planningValable(r.planning)) non('planning');
    if (r.tolerance !== undefined && !(Number.isInteger(r.tolerance) && r.tolerance >= 0 && r.tolerance <= 120)) non('tolérance');
  }

  // 7 jours, 0 à 2 plages chacun, heures HH:MM, début < fin, la seconde plage après la première.
  function planningValable(pl) {
    const H = /^([01]\d|2[0-3]):[0-5]\d$/;
    return Array.isArray(pl) && pl.length === 7 && pl.every((j) => Array.isArray(j) && j.length <= 2 &&
      j.every((x) => Array.isArray(x) && x.length === 2 && H.test(x[0]) && H.test(x[1]) && x[0] < x[1]) &&
      (j.length < 2 || j[0][1] <= j[1][0]));
  }

  const CALC = {
    jourISO, heureDe, ajouterJours, dateFr, dureeTexte, prochainType, doublon, minutes,
    etatJour, semaineDe, exportDu, csv, verifierSauvegarde, versDate, NOMS_ETAT,
    PLANNING_DEFAUT, plagesDu, ecartsJour, bilanJour, rappelMois, messageArrivee, messageSortie, absenceTexte, absenceTotal, planningValable,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = CALC;
  else racine.CALC = CALC;
})(typeof window !== 'undefined' ? window : globalThis);
