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
  assert.equal(l[0], 'Date;Nom;Arrivée;Sortie;Durée;État');
  assert.ok(l.includes('07/12/2026;Karim;;;0:00;absent'));
  assert.ok(l.includes('08/12/2026;Karim;08:00;16:30;8:30;présent'));
  assert.ok(l.includes(';Karim (total);;;8:30;'));
});

test('csv : plusieurs paires sur une journée, personne inactive avec pointages, semaine vide', () => {
  const ancien = { id: 'z', nom: 'Zoé', jours: [1, 2, 3, 4, 5], code: null, actif: false };
  const pts = [pt('2026-12-08', '08:00', 'arrivee'), pt('2026-12-08', '12:00', 'sortie'),
    pt('2026-12-08', '13:00', 'arrivee'), pt('2026-12-08', '17:00', 'sortie'),
    pt('2026-12-08', '09:00', 'arrivee', 'z'), pt('2026-12-08', '10:00', 'sortie', 'z')];
  const l = C.csv([KARIM, ancien], pts, [], R, '2026-12-08', '2026-12-08', d('2026-12-10')).slice(1).trim().split('\r\n');
  assert.ok(l.includes('08/12/2026;Karim;08:00 / 13:00;12:00 / 17:00;8:00;présent'));
  assert.ok(l.includes('08/12/2026;Zoé;09:00;10:00;1:00;présent'));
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
  assert.ok(apres.includes('08/12/2026;Karim;08:00;;0:00;sortie manquante'));
  const pendant = C.csv([KARIM], pts, [], R, '2026-12-08', '2026-12-08', d('2026-12-08', '10:00')).slice(1).trim().split('\r\n');
  assert.ok(pendant.includes('08/12/2026;Karim;08:00;;0:00;en cours'));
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
