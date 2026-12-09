const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../calcul.js');

const R = { email: 'x@y.z', jourExport: 5, fermeture: '19:00', codes: false, mdp: null, dernierExport: null, depuis: '2026-12-07' };
const KARIM = { id: 'k', nom: 'Karim', jours: [1, 2, 3, 4, 5], code: null, actif: true };
let n = 0;
function pt(date, heure, type, personneId = 'k') {
  const [a, m, j] = date.split('-').map(Number); const [h, mi] = heure.split(':').map(Number);
  return { id: 'p' + (++n), personneId, date, heure, type, t: new Date(a, m - 1, j, h, mi).getTime() };
}
function d(date, heure = '12:00') {
  const [a, m, j] = date.split('-').map(Number); const [h, mi] = heure.split(':').map(Number);
  return new Date(a, m - 1, j, h, mi);
}
// 2026-12-08 = mardi, 2026-12-12 = samedi, 2026-12-11 = vendredi

test('jourISO en heure locale', () => {
  assert.equal(C.jourISO(d('2026-12-08', '23:59')), '2026-12-08');
  assert.equal(C.jourISO(d('2026-01-05', '00:01')), '2026-01-05');
});

test('prochainType', () => {
  assert.equal(C.prochainType([]), 'arrivee');
  assert.equal(C.prochainType([pt('2026-12-08', '08:00', 'arrivee')]), 'sortie');
  assert.equal(C.prochainType([pt('2026-12-08', '08:00', 'arrivee'), pt('2026-12-08', '12:00', 'sortie')]), 'arrivee');
});

test('prochainType ignore les pointages supprimés', () => {
  const a = pt('2026-12-08', '08:00', 'arrivee'); a.supprime = true;
  assert.equal(C.prochainType([a]), 'arrivee');
});

test('doublon dans les 60 secondes', () => {
  const p = pt('2026-12-08', '08:00', 'arrivee');
  assert.equal(C.doublon([p], p.t + 30000), true);
  assert.equal(C.doublon([p], p.t + 61000), false);
  assert.equal(C.doublon([], p.t), false);
});

test('minutes travaillées', () => {
  const j = [pt('2026-12-08', '08:00', 'arrivee'), pt('2026-12-08', '12:30', 'sortie'),
    pt('2026-12-08', '14:00', 'arrivee'), pt('2026-12-08', '18:00', 'sortie')];
  assert.equal(C.minutes(j), 510);
  assert.equal(C.minutes([pt('2026-12-08', '08:00', 'arrivee')]), 0);
});

test('minutes : ordre de saisie quelconque (pointage ajouté après coup)', () => {
  const j = [pt('2026-12-08', '14:00', 'arrivee'), pt('2026-12-08', '18:00', 'sortie'),
    pt('2026-12-08', '08:00', 'arrivee'), pt('2026-12-08', '12:00', 'sortie')];
  assert.equal(C.minutes(j), 480);
});

test('etatJour : non prévu, pas arrivé, absent', () => {
  assert.equal(C.etatJour(KARIM, '2026-12-12', [], [], R, d('2026-12-12', '20:00')).etat, 'non-prevu');
  assert.equal(C.etatJour(KARIM, '2026-12-08', [], [], R, d('2026-12-08', '10:00')).etat, 'pas-arrive');
  assert.equal(C.etatJour(KARIM, '2026-12-08', [], [], R, d('2026-12-08', '19:01')).etat, 'absent');
  assert.equal(C.etatJour(KARIM, '2026-12-08', [], [], R, d('2026-12-09', '08:00')).etat, 'absent');
});

test('etatJour : congé et cabinet fermé', () => {
  const conge = { id: 'a', personneId: 'k', debut: '2026-12-07', fin: '2026-12-09', motif: 'congé' };
  const ferme = { id: 'b', personneId: null, debut: '2026-12-08', fin: '2026-12-08', motif: 'férié' };
  assert.equal(C.etatJour(KARIM, '2026-12-08', [], [conge], R, d('2026-12-08', '20:00')).etat, 'conge');
  assert.equal(C.etatJour(KARIM, '2026-12-08', [], [ferme], R, d('2026-12-08', '20:00')).etat, 'ferme');
  assert.equal(C.etatJour(KARIM, '2026-12-10', [], [conge], R, d('2026-12-10', '20:00')).etat, 'absent');
});

test('etatJour : présent, parti, sortie manquante', () => {
  const a = pt('2026-12-08', '08:00', 'arrivee');
  const e = C.etatJour(KARIM, '2026-12-08', [a], [], R, d('2026-12-08', '10:00'));
  assert.equal(e.etat, 'present'); assert.equal(e.depuis, '08:00');
  const s = pt('2026-12-08', '12:30', 'sortie');
  const e2 = C.etatJour(KARIM, '2026-12-08', [a, s], [], R, d('2026-12-08', '13:00'));
  assert.equal(e2.etat, 'parti'); assert.equal(e2.depuis, '12:30'); assert.equal(e2.minutes, 270);
  assert.equal(C.etatJour(KARIM, '2026-12-08', [a], [], R, d('2026-12-09', '08:00')).etat, 'sortie-manquante');
  // après la fermeture le même jour, encore « présent » : il peut finir tard
  assert.equal(C.etatJour(KARIM, '2026-12-08', [a], [], R, d('2026-12-08', '20:00')).etat, 'present');
});

test('etatJour : ne prend que les pointages de la personne et du jour', () => {
  const autre = pt('2026-12-08', '08:00', 'arrivee', 'z');
  const veille = pt('2026-12-07', '08:00', 'arrivee');
  assert.equal(C.etatJour(KARIM, '2026-12-08', [autre, veille], [], R, d('2026-12-08', '10:00')).etat, 'pas-arrive');
});

test('etatJour : travail un jour non prévu compte', () => {
  const a = pt('2026-12-12', '09:00', 'arrivee');
  assert.equal(C.etatJour(KARIM, '2026-12-12', [a], [], R, d('2026-12-12', '10:00')).etat, 'present');
});

test('semaineDe', () => {
  assert.deepEqual(C.semaineDe('2026-12-10'), { debut: '2026-12-07', fin: '2026-12-13' });
  assert.deepEqual(C.semaineDe('2026-12-13'), { debut: '2026-12-07', fin: '2026-12-13' });
  assert.deepEqual(C.semaineDe('2026-12-07'), { debut: '2026-12-07', fin: '2026-12-13' });
  assert.deepEqual(C.semaineDe('2027-01-01'), { debut: '2026-12-28', fin: '2027-01-03' });
});

test('exportDu', () => {
  // mise en service le lundi 07/12 ; export le vendredi après 19:00
  assert.equal(C.exportDu(R, d('2026-12-11', '18:00')), null);
  assert.deepEqual(C.exportDu(R, d('2026-12-11', '19:00')), { debut: '2026-12-07', fin: '2026-12-11' });
  assert.deepEqual(C.exportDu(R, d('2026-12-14', '09:00')), { debut: '2026-12-07', fin: '2026-12-11' });
  assert.equal(C.exportDu({ ...R, dernierExport: '2026-12-11' }, d('2026-12-14', '09:00')), null);
  assert.equal(C.exportDu({ ...R, dernierExport: '2026-12-11' }, d('2026-12-11', '20:00')), null);
  // samedi et dimanche partent avec l'export suivant
  assert.deepEqual(C.exportDu({ ...R, dernierExport: '2026-12-11' }, d('2026-12-18', '19:30')), { debut: '2026-12-12', fin: '2026-12-18' });
  // semaines oubliées : la période part du lendemain du dernier export
  assert.deepEqual(C.exportDu({ ...R, dernierExport: '2026-12-11' }, d('2026-12-28', '09:00')), { debut: '2026-12-12', fin: '2026-12-25' });
  // jour d'export dimanche (0)
  assert.equal(C.exportDu({ ...R, jourExport: 0 }, d('2026-12-12', '20:00')), null);
  assert.deepEqual(C.exportDu({ ...R, jourExport: 0 }, d('2026-12-13', '19:00')), { debut: '2026-12-07', fin: '2026-12-13' });
  // mise en service un mercredi : première période depuis ce mercredi
  assert.deepEqual(C.exportDu({ ...R, depuis: '2026-12-09' }, d('2026-12-11', '19:05')), { debut: '2026-12-09', fin: '2026-12-11' });
  // sans date de mise en service : semaine du jour d'export
  assert.deepEqual(C.exportDu({ ...R, depuis: null }, d('2026-12-11', '19:05')), { debut: '2026-12-07', fin: '2026-12-11' });
});

test('csv', () => {
  const pts = [pt('2026-12-08', '08:00', 'arrivee'), pt('2026-12-08', '16:30', 'sortie')];
  const txt = C.csv([KARIM], pts, [], R, '2026-12-07', '2026-12-09', d('2026-12-10', '09:00'));
  assert.ok(txt.startsWith('﻿'));
  const l = txt.slice(1).trim().split('\r\n');
  assert.equal(l[0], 'Date;Nom;Arrivée;Sortie;Durée;Retard;Absence;Heures sup.;État');
  assert.ok(l.includes('07/12/2026;Karim;;;0:00;;journée;;absent'));
  assert.ok(l.includes('08/12/2026;Karim;08:00;16:30;8:30;;16:30–17:00;;présent'));
  assert.ok(l.includes(';Karim (total);;;8:30;;2 j + 0:30;;'));
});

test('csv : plusieurs paires sur une journée, personne inactive avec pointages, semaine vide', () => {
  const ancien = { id: 'z', nom: 'Zoé', jours: [1, 2, 3, 4, 5], code: null, actif: false };
  const pts = [pt('2026-12-08', '08:00', 'arrivee'), pt('2026-12-08', '12:00', 'sortie'),
    pt('2026-12-08', '13:00', 'arrivee'), pt('2026-12-08', '17:00', 'sortie'),
    pt('2026-12-08', '09:00', 'arrivee', 'z'), pt('2026-12-08', '10:00', 'sortie', 'z')];
  const l = C.csv([KARIM, ancien], pts, [], R, '2026-12-08', '2026-12-08', d('2026-12-10')).slice(1).trim().split('\r\n');
  assert.ok(l.includes('08/12/2026;Karim;08:00 / 13:00;12:00 / 17:00;8:00;;12:00–13:00;;présent'));
  assert.ok(l.includes('08/12/2026;Zoé;09:00;10:00;1:00;;10:00–17:00;;présent'));
  const ancien2 = C.csv([ancien], [], [], R, '2026-12-08', '2026-12-08', d('2026-12-10'));
  assert.equal(ancien2.slice(1).trim().split('\r\n').length, 1); // inactive sans pointage : rien
  const vide = C.csv([KARIM], [], [], R, '2026-12-07', '2026-12-13', d('2026-12-14')).slice(1).trim().split('\r\n');
  assert.equal(vide.filter(x => x.endsWith(';absent')).length, 5);
});

test('csv : point-virgule ou guillemet dans un nom', () => {
  const p = { ...KARIM, nom: 'Karim; "K"' };
  const txt = C.csv([p], [], [], R, '2026-12-08', '2026-12-08', d('2026-12-10'));
  assert.ok(txt.includes('"Karim; ""K"""'));
});

test('csv : arrivée sans sortie', () => {
  const pts = [pt('2026-12-08', '08:00', 'arrivee')];
  const apres = C.csv([KARIM], pts, [], R, '2026-12-08', '2026-12-08', d('2026-12-08', '19:30')).slice(1).trim().split('\r\n');
  assert.ok(apres.includes('08/12/2026;Karim;08:00;;0:00;;;;sortie manquante'));
  const pendant = C.csv([KARIM], pts, [], R, '2026-12-08', '2026-12-08', d('2026-12-08', '10:00')).slice(1).trim().split('\r\n');
  assert.ok(pendant.includes('08/12/2026;Karim;08:00;;0:00;;;;en cours'));
});

test('dureeTexte', () => {
  assert.equal(C.dureeTexte(510), '8:30');
  assert.equal(C.dureeTexte(5), '0:05');
  assert.equal(C.dureeTexte(0), '0:00');
});

test('verifierSauvegarde : accepte une sauvegarde correcte, refuse le reste', () => {
  const bonne = { version: 1, application: 'pointage-cabinet', le: '2026-12-08T10:00:00Z',
    personnes: [KARIM], pointages: [pt('2026-12-08', '08:00', 'arrivee')],
    absences: [{ id: 'a', personneId: null, debut: '2026-12-08', fin: '2026-12-08', motif: '' }], reglages: R };
  assert.doesNotThrow(() => C.verifierSauvegarde(bonne));
  const mauvaises = [
    null, { ...bonne, version: 2 }, { ...bonne, application: 'autre' },
    { ...bonne, pointages: 'x' }, { ...bonne, absences: undefined },
    { ...bonne, personnes: [{ ...KARIM, id: undefined }] },
    { ...bonne, personnes: [{ ...KARIM, jours: 'lundi' }] },
    { ...bonne, pointages: [{ ...bonne.pointages[0], heure: '<img src=x onerror=alert(1)>' }] },
    { ...bonne, pointages: [{ ...bonne.pointages[0], date: '08/12/2026' }] },
    { ...bonne, pointages: [{ ...bonne.pointages[0], type: 'pause' }] },
    { ...bonne, absences: [{ ...bonne.absences[0], fin: 'demain' }] },
    { ...bonne, reglages: { ...R, fermeture: '7h' } },
  ];
  for (const m of mauvaises) assert.throws(() => C.verifierSauvegarde(m), /sauvegarde/i);
});

// ---------- Planning, retards, absences, heures sup. ----------
// 2026-12-07 lundi, 2026-12-11 vendredi, 2026-12-12 samedi, 2026-12-13 dimanche
const LUN = [['09:00', '17:00']], VEN = [['09:00', '12:30'], ['14:00', '18:30']];
const E = (pts, plages, tol = 0, jusqua = null) => C.ecartsJour(pts, plages, tol, jusqua);

test('planning de départ', () => {
  assert.deepEqual(C.PLANNING_DEFAUT[0], []);
  for (const j of [1, 2, 3, 4]) assert.deepEqual(C.PLANNING_DEFAUT[j], LUN);
  assert.deepEqual(C.PLANNING_DEFAUT[5], VEN);
  assert.deepEqual(C.PLANNING_DEFAUT[6], [['09:00', '13:30']]);
});

test('ecartsJour : à l\'heure, retard, sortie avant l\'heure', () => {
  const ok = E([pt('2026-12-07', '09:00', 'arrivee'), pt('2026-12-07', '17:00', 'sortie')], LUN);
  assert.deepEqual([ok.retard, ok.absences, ok.sup], [0, [], 0]);
  const tard = E([pt('2026-12-07', '09:10', 'arrivee'), pt('2026-12-07', '17:00', 'sortie')], LUN);
  assert.equal(tard.retard, 10);
  assert.deepEqual(tard.retards, [{ debut: '09:00', arrivee: '09:10', minutes: 10 }]);
  const tot = E([pt('2026-12-07', '09:00', 'arrivee'), pt('2026-12-07', '13:00', 'sortie')], LUN);
  assert.deepEqual(tot.absences, [['13:00', '17:00']]);
  assert.equal(tot.absenceMin, 240);
  const dix = E([pt('2026-12-07', '09:00', 'arrivee'), pt('2026-12-07', '10:00', 'sortie')], LUN);
  assert.deepEqual(dix.absences, [['10:00', '17:00']]);
});

test('ecartsJour : vendredi', () => {
  const sansRetour = E([pt('2026-12-11', '09:00', 'arrivee'), pt('2026-12-11', '12:30', 'sortie')], VEN);
  assert.deepEqual(sansRetour.absences, [['14:00', '18:30']]);
  assert.equal(sansRetour.retard, 0);
  const retour = E([pt('2026-12-11', '09:00', 'arrivee'), pt('2026-12-11', '12:30', 'sortie'),
    pt('2026-12-11', '14:20', 'arrivee'), pt('2026-12-11', '18:30', 'sortie')], VEN);
  assert.equal(retour.retard, 20);
  assert.deepEqual(retour.retards, [{ debut: '14:00', arrivee: '14:20', minutes: 20 }]);
  const seize = E([pt('2026-12-11', '09:00', 'arrivee'), pt('2026-12-11', '12:30', 'sortie'),
    pt('2026-12-11', '14:00', 'arrivee'), pt('2026-12-11', '16:00', 'sortie')], VEN);
  assert.deepEqual(seize.absences, [['16:00', '18:30']]);
  const midi = E([pt('2026-12-11', '09:00', 'arrivee'), pt('2026-12-11', '12:00', 'sortie')], VEN);
  assert.deepEqual(midi.absences, [['12:00', '12:30'], ['14:00', '18:30']]);
  const resteMidi = E([pt('2026-12-11', '09:00', 'arrivee'), pt('2026-12-11', '18:30', 'sortie')], VEN);
  assert.deepEqual([resteMidi.retard, resteMidi.absences, resteMidi.sup], [0, [], 0]);
});

test('ecartsJour : heures supplémentaires (après la fin seulement)', () => {
  const tard = E([pt('2026-12-07', '09:00', 'arrivee'), pt('2026-12-07', '17:45', 'sortie')], LUN);
  assert.equal(tard.sup, 45);
  const tot = E([pt('2026-12-07', '08:30', 'arrivee'), pt('2026-12-07', '17:00', 'sortie')], LUN);
  assert.deepEqual([tot.sup, tot.retard], [0, 0]);
  const retardEtSup = E([pt('2026-12-07', '09:30', 'arrivee'), pt('2026-12-07', '18:00', 'sortie')], LUN);
  assert.deepEqual([retardEtSup.retard, retardEtSup.sup], [30, 60]);
  const nonPrevu = E([pt('2026-12-13', '10:00', 'arrivee'), pt('2026-12-13', '12:15', 'sortie')], []);
  assert.deepEqual([nonPrevu.sup, nonPrevu.retard, nonPrevu.absences], [135, 0, []]);
});

test('ecartsJour : tolérance, désordre, arrivée sans sortie, journée en cours', () => {
  assert.equal(E([pt('2026-12-07', '09:04', 'arrivee'), pt('2026-12-07', '17:00', 'sortie')], LUN, 5).retard, 0);
  assert.equal(E([pt('2026-12-07', '09:06', 'arrivee'), pt('2026-12-07', '17:00', 'sortie')], LUN, 5).retard, 6);
  assert.deepEqual(E([pt('2026-12-07', '09:00', 'arrivee'), pt('2026-12-07', '16:57', 'sortie')], LUN, 5).absences, []);
  const desordre = E([pt('2026-12-07', '17:00', 'sortie'), pt('2026-12-07', '09:10', 'arrivee')], LUN);
  assert.equal(desordre.retard, 10);
  const ouverte = E([pt('2026-12-07', '09:00', 'arrivee')], LUN);
  assert.deepEqual([ouverte.retard, ouverte.absences, ouverte.sup], [0, [], 0]);
  // aujourd'hui à 11:00, sortie à 10:00 : peut encore revenir
  const enCours = E([pt('2026-12-07', '09:00', 'arrivee'), pt('2026-12-07', '10:00', 'sortie')], LUN, 0, 11 * 60);
  assert.deepEqual(enCours.absences, []);
  // aujourd'hui à 9:30, pas encore arrivée : rien encore
  assert.deepEqual(E([], LUN, 0, 9 * 60 + 30).absences, []);
  // revenue à 10:30, aujourd'hui 11:00 : l'absence 10:00–10:30 est passée
  const revenue = E([pt('2026-12-07', '09:00', 'arrivee'), pt('2026-12-07', '10:00', 'sortie'),
    pt('2026-12-07', '10:30', 'arrivee')], LUN, 0, 11 * 60);
  assert.deepEqual(revenue.absences, [['10:00', '10:30']]);
  const supp = pt('2026-12-07', '09:00', 'arrivee'); supp.supprime = true;
  assert.equal(E([supp, pt('2026-12-07', '09:20', 'arrivee'), pt('2026-12-07', '17:00', 'sortie')], LUN).retard, 20);
});

test('plagesDu et bilanJour', () => {
  const r = { ...R, planning: C.PLANNING_DEFAUT, tolerance: 0 };
  assert.deepEqual(C.plagesDu(KARIM, '2026-12-07', [], r), LUN);
  assert.deepEqual(C.plagesDu(KARIM, '2026-12-12', [], r), []); // samedi non coché
  assert.deepEqual(C.plagesDu(KARIM, '2026-12-07', [{ id: 'a', personneId: 'k', debut: '2026-12-07', fin: '2026-12-07' }], r), []);
  assert.deepEqual(C.plagesDu(KARIM, '2026-12-07', [], R), LUN); // réglages sans planning : planning de départ
  const absent = C.bilanJour(KARIM, '2026-12-07', [], [], r, d('2026-12-08'));
  assert.equal(absent.journee, true);
  const samedi = C.bilanJour(KARIM, '2026-12-12', [pt('2026-12-12', '09:00', 'arrivee'), pt('2026-12-12', '11:00', 'sortie')], [], r, d('2026-12-14'));
  assert.equal(samedi.sup, 120);
  const ajd = C.bilanJour(KARIM, '2026-12-07', [pt('2026-12-07', '09:00', 'arrivee'), pt('2026-12-07', '10:00', 'sortie')], [], r, d('2026-12-07', '11:00'));
  assert.deepEqual(ajd.absences, []);
  assert.equal(C.absenceTexte({ journee: true, absences: [] }), 'journée');
  assert.equal(C.absenceTexte({ journee: false, absences: [['12:00', '12:30'], ['14:00', '18:30']] }), '12:00–12:30 / 14:00–18:30');
});

test('csv : retard, absence, heures sup.', () => {
  const pts = [pt('2026-12-07', '09:10', 'arrivee'), pt('2026-12-07', '13:00', 'sortie'),
    pt('2026-12-08', '09:00', 'arrivee'), pt('2026-12-08', '18:00', 'sortie')];
  const l = C.csv([KARIM], pts, [], R, '2026-12-07', '2026-12-09', d('2026-12-10')).slice(1).trim().split('\r\n');
  assert.equal(l[0], 'Date;Nom;Arrivée;Sortie;Durée;Retard;Absence;Heures sup.;État');
  assert.ok(l.includes('07/12/2026;Karim;09:10;13:00;3:50;0:10;13:00–17:00;;présent'));
  assert.ok(l.includes('08/12/2026;Karim;09:00;18:00;9:00;;;1:00;présent'));
  assert.ok(l.includes('09/12/2026;Karim;;;0:00;;journée;;absent'));
  assert.ok(l.includes(';Karim (total);;;12:50;0:10;1 j + 4:00;1:00;'));
});

test('sauvegarde : planning et tolérance contrôlés s\'ils sont là', () => {
  const s = { version: 1, application: 'pointage-cabinet', personnes: [], pointages: [], absences: [], reglages: { ...R } };
  assert.doesNotThrow(() => C.verifierSauvegarde(s));
  assert.doesNotThrow(() => C.verifierSauvegarde({ ...s, reglages: { ...R, planning: C.PLANNING_DEFAUT, tolerance: 5 } }));
  assert.throws(() => C.verifierSauvegarde({ ...s, reglages: { ...R, planning: [[['9h', '17:00']]] } }));
  assert.throws(() => C.verifierSauvegarde({ ...s, reglages: { ...R, planning: C.PLANNING_DEFAUT, tolerance: -1 } }));
  const inverse = C.PLANNING_DEFAUT.map((x) => x.slice()); inverse[1] = [['17:00', '09:00']];
  assert.throws(() => C.verifierSauvegarde({ ...s, reglages: { ...R, planning: inverse } }));
});

test('relecture : rien avant la mise en service', () => {
  const r = { ...R, depuis: '2026-12-09' };
  const b = C.bilanJour(KARIM, '2026-12-07', [], [], r, d('2026-12-10'));
  assert.deepEqual([b.journee, b.absences], [false, []]);
  const l = C.csv([KARIM], [], [], r, '2026-12-07', '2026-12-09', d('2026-12-10')).slice(1).trim().split('\r\n');
  assert.ok(l.includes(';Karim (total);;;0:00;;1 j;;'));
});

test('relecture : sortie sans arrivée = arrivée manquante, pas d\'absence inventée', () => {
  const e = E([pt('2026-12-07', '17:00', 'sortie')], LUN);
  assert.equal(e.arriveeManquante, true);
  assert.deepEqual([e.absences, e.retard], [[], 0]);
  const e2 = E([pt('2026-12-07', '09:00', 'arrivee'), pt('2026-12-07', '12:00', 'sortie'), pt('2026-12-07', '17:30', 'sortie')], LUN);
  assert.equal(e2.arriveeManquante, true);
  assert.deepEqual(e2.absences, []);
  assert.equal(C.absenceTexte(e2), 'arrivée manquante');
  const l = C.csv([KARIM], [pt('2026-12-07', '17:00', 'sortie')], [], R, '2026-12-07', '2026-12-07', d('2026-12-08')).slice(1).trim().split('\r\n');
  assert.ok(l.includes('07/12/2026;Karim;;17:00;0:00;;arrivée manquante;;à vérifier'));
});

test('relecture : aujourd\'hui, journée finie sans pointage = journée', () => {
  const b = C.bilanJour(KARIM, '2026-12-07', [], [], R, d('2026-12-07', '17:30'));
  assert.deepEqual([b.journee, b.absences], [true, []]);
  const avant = C.bilanJour(KARIM, '2026-12-07', [], [], R, d('2026-12-07', '16:00'));
  assert.deepEqual([avant.journee, avant.absences], [false, []]);
});

test('rappel du mois au pointage', () => {
  // décembre 2026 : lundi 07 retard 9:10, mardi 08 sortie 13:00, mercredi 09 absent, jeudi 10 à 9:20 (aujourd'hui)
  const pts = [pt('2026-12-07', '09:10', 'arrivee'), pt('2026-12-07', '17:00', 'sortie'),
    pt('2026-12-08', '09:00', 'arrivee'), pt('2026-12-08', '13:00', 'sortie'),
    pt('2026-12-10', '09:20', 'arrivee')];
  const r = { ...R, depuis: '2026-12-07' };
  const m = C.rappelMois(KARIM, pts, [], r, d('2026-12-10', '09:20'));
  assert.deepEqual(m, { retardJour: 20, retards: 2, absences: 2 });
  // pas de rappel en début de mois propre
  assert.deepEqual(C.rappelMois(KARIM, [pt('2026-12-01', '09:00', 'arrivee')], [], r, d('2026-12-01', '09:00')), { retardJour: 0, retards: 0, absences: 0 });
});

test('messages : arrivée', () => {
  const rien = { retardJour: 0, retards: 0, absences: 0 };
  assert.deepEqual(C.messageArrivee('Amina', '08:58', false, rien),
    { titre: 'Bonjour Amina !', lignes: ['Bonne journée !'], classe: '', duree: 3000 });
  assert.deepEqual(C.messageArrivee('Amina', '14:00', true, rien).titre, 'Bon retour, Amina !');
  assert.deepEqual(C.messageArrivee('Amina', '14:00', true, rien).lignes, ['Bon après-midi !']);
  assert.deepEqual(C.messageArrivee('Amina', '09:12', false, { retardJour: 12, retards: 2, absences: 1 }),
    { titre: 'Bonjour Amina !', lignes: ['12 min de retard', 'Ce mois-ci : 2 retards · 1 absence'], classe: 'en-retard', duree: 5000 });
  assert.deepEqual(C.messageArrivee('Amina', '10:30', false, { retardJour: 90, retards: 1, absences: 0 }).lignes,
    ['1 h 30 de retard', 'Ce mois-ci : 1 retard · 0 absence']);
});

test('messages : sortie', () => {
  assert.deepEqual(C.messageSortie('Amina', '17:00', LUN, 0),
    { titre: 'Merci pour votre journée, Amina !', lignes: ['Bonne soirée !'], classe: 'sortie', duree: 3000 });
  assert.deepEqual(C.messageSortie('Amina', '17:30', LUN, 0).lignes, ['Bonne soirée !']); // pas de phrase sur les minutes en plus (choix du clinicien)
  assert.deepEqual(C.messageSortie('Amina', '13:30', [['09:00', '13:30']], 0).lignes, ['Bonne fin de journée !']);
  assert.deepEqual(C.messageSortie('Amina', '12:30', VEN, 0),
    { titre: 'Bon appétit, Amina !', lignes: ['À tout à l\'heure.'], classe: 'sortie', duree: 3000 });
  assert.deepEqual(C.messageSortie('Amina', '16:15', LUN, 0),
    { titre: 'Au revoir Amina', lignes: ['Sortie anticipée : 45 min avant 17:00', 'Bonne fin de journée.'], classe: 'en-retard', duree: 5000 });
  assert.deepEqual(C.messageSortie('Amina', '12:00', VEN, 0).lignes[0], 'Sortie anticipée : 30 min avant 12:30');
  assert.deepEqual(C.messageSortie('Amina', '10:00', LUN, 0).lignes[0], 'Sortie anticipée : 7 h avant 17:00');
  assert.equal(C.messageSortie('Amina', '16:57', LUN, 5).titre, 'Merci pour votre journée, Amina !'); // dans la tolérance
  assert.deepEqual(C.messageSortie('Amina', '12:00', [], 0),
    { titre: 'Merci, Amina !', lignes: ['Bonne fin de journée !'], classe: 'sortie', duree: 3000 });
});

test("rappel : retard de ce pointage seulement (retour à l'heure après un retard le matin)", () => {
  const r = { ...R, depuis: '2026-12-11' };
  const pts = [pt('2026-12-11', '09:10', 'arrivee'), pt('2026-12-11', '12:30', 'sortie'), pt('2026-12-11', '14:00', 'arrivee')];
  assert.equal(C.rappelMois(KARIM, pts, [], r, d('2026-12-11', '14:00')).retardJour, 0);
  const tard = [pt('2026-12-11', '09:00', 'arrivee'), pt('2026-12-11', '12:30', 'sortie'), pt('2026-12-11', '14:20', 'arrivee')];
  assert.equal(C.rappelMois(KARIM, tard, [], r, d('2026-12-11', '14:20')).retardJour, 20);
});
