/* Pointage du cabinet — enregistrement dans la tablette (IndexedDB). Rien ne sort de l'appareil. */
(function () {
  'use strict';
  const NOM = 'pointage', VERSION = 1;
  const MAGASINS = ['personnes', 'pointages', 'absences', 'reglages'];
  let base = null;

  function req(r) {
    return new Promise((ok, ko) => { r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
  }
  function fin(tx) {
    return new Promise((ok, ko) => { tx.oncomplete = () => ok(); tx.onerror = () => ko(tx.error); tx.onabort = () => ko(tx.error); });
  }
  function magasin(nom, mode) { return base.transaction(nom, mode).objectStore(nom); }

  async function ouvrir() {
    if (base) return base;
    const r = indexedDB.open(NOM, VERSION);
    r.onupgradeneeded = () => {
      const db = r.result;
      if (!db.objectStoreNames.contains('personnes')) db.createObjectStore('personnes', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('pointages')) db.createObjectStore('pointages', { keyPath: 'id' }).createIndex('date', 'date');
      if (!db.objectStoreNames.contains('absences')) db.createObjectStore('absences', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('reglages')) db.createObjectStore('reglages');
    };
    base = await req(r);
    // Demande à la tablette de ne pas effacer ces données pour faire de la place.
    try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch (e) { /* sans effet */ }
    return base;
  }

  const tous = (nom) => req(magasin(nom, 'readonly').getAll());
  const garder = (nom, objet) => req(magasin(nom, 'readwrite').put(objet));

  function id() {
    return (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
  }

  async function pointages(debut, finJour) {
    const ix = magasin('pointages', 'readonly').index('date');
    return req(ix.getAll(IDBKeyRange.bound(debut, finJour)));
  }

  async function corrigerPointage(idPt, nouveau) {
    const st = magasin('pointages', 'readwrite');
    const p = await req(st.get(idPt));
    if (!p) throw new Error('Pointage introuvable');
    const avant = p.supprime ? null : { heure: p.heure, type: p.type };
    p.correction = { le: Date.now(), avant: p.correction && p.correction.avant !== undefined ? p.correction.avant : avant };
    if (nouveau === null) p.supprime = true;
    else { p.heure = nouveau.heure; p.type = nouveau.type; delete p.supprime; }
    await req(st.put(p));
    return p;
  }

  const DEFAUT = { email: '', jourExport: 5, fermeture: '19:00', codes: false, mdp: null, dernierExport: null, depuis: null,
    planning: window.CALC.PLANNING_DEFAUT, tolerance: 0 };
  async function reglages() {
    const r = await req(magasin('reglages', 'readonly').get('r'));
    return JSON.parse(JSON.stringify(Object.assign({}, DEFAUT, r || {})));
  }
  const garderReglages = (r) => req(magasin('reglages', 'readwrite').put(r, 'r'));

  async function sauvegarde() {
    const s = { version: 1, application: 'pointage-cabinet', le: new Date().toISOString() };
    for (const m of ['personnes', 'pointages', 'absences']) s[m] = await tous(m);
    s.reglages = await reglages();
    return s;
  }

  async function restaurer(s) {
    window.CALC.verifierSauvegarde(s); // tout est contrôlé avant d'effacer quoi que ce soit
    const tx = base.transaction(MAGASINS, 'readwrite');
    const termine = fin(tx);
    try {
      for (const m of MAGASINS) tx.objectStore(m).clear();
      for (const m of ['personnes', 'pointages', 'absences']) for (const o of s[m]) tx.objectStore(m).put(o);
      tx.objectStore('reglages').put(Object.assign({}, DEFAUT, s.reglages), 'r');
    } catch (e) {
      tx.abort(); // rien n'est effacé
      await termine.catch(() => {});
      throw e;
    }
    await termine;
  }

  async function toutEffacer() {
    const tx = base.transaction(MAGASINS, 'readwrite');
    for (const m of MAGASINS) tx.objectStore(m).clear();
    await fin(tx);
  }

  window.DONNEES = {
    ouvrir, id,
    personnes: () => tous('personnes'),
    garderPersonne: (p) => garder('personnes', p),
    pointages, ajouterPointage: (p) => garder('pointages', p), corrigerPointage,
    absences: () => tous('absences'),
    garderAbsence: (a) => garder('absences', a),
    retirerAbsence: (i) => req(magasin('absences', 'readwrite').delete(i)),
    reglages, garderReglages, sauvegarde, restaurer, toutEffacer,
  };
})();
