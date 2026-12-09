/* Pointage du cabinet — écrans (personnel et responsable). */
(function () {
  'use strict';
  const C = window.CALC, D = window.DONNEES;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const JOURS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
  const JOURS_LONGS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
  const ORDRE_JOURS = [1, 2, 3, 4, 5, 6, 0];
  const LIBELLES = { present: 'présent', parti: 'parti', absent: 'absent', conge: 'congé', ferme: 'fermé',
    'sortie-manquante': 'sortie manquante', 'pas-arrive': 'pas arrivé', 'non-prevu': 'non prévu' };
  const INACTIVITE_ADMIN = 3 * 60 * 1000;

  const etat = { personnes: [], absences: [], r: null, aujourdHui: '', minute: '', verrou: false };
  const maintenant = () => (window.__horloge ? window.__horloge() : new Date()); // __horloge : essais seulement

  // ---------- Écran du personnel ----------
  async function charger() {
    etat.personnes = (await D.personnes()).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
    etat.absences = await D.absences();
    etat.r = await D.reglages();
  }

  async function dessinerGrille() {
    const m = maintenant(), jour = C.jourISO(m);
    etat.aujourdHui = jour;
    $('date').textContent = m.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    $('heure').textContent = C.heureDe(m);
    const pts = await D.pointages(jour, jour);
    const actifs = etat.personnes.filter((p) => p.actif);
    $('vide').hidden = actifs.length > 0;
    $('grille').innerHTML = actifs.map((p) => {
      const e = C.etatJour(p, jour, pts, etat.absences, etat.r, m);
      let txt = LIBELLES[e.etat];
      if (e.etat === 'present') txt = 'arrivé à ' + e.depuis;
      else if (e.etat === 'parti') txt = 'parti à ' + e.depuis;
      else if (e.etat === 'absent' || e.etat === 'non-prevu') txt = 'pas arrivé';
      return '<button class="nom ' + e.etat + '" data-id="' + esc(p.id) + '"><span class="n">' + esc(p.nom) +
        '</span><span class="e">' + esc(txt) + '</span></button>';
    }).join('');
    majBandeau();
  }

  function majBandeau() {
    const du = etat.r && etat.r.depuis ? C.exportDu(etat.r, maintenant()) : null;
    const b = $('bandeau');
    b.hidden = !du;
    if (du) b.textContent = '📤 Export de la semaine prêt (du ' + C.dateFr(du.debut) + ' au ' + C.dateFr(du.fin) + ') — toucher pour l\'envoyer';
    preparerExport(du).catch(() => { exportPret = null; });
  }

  function confirmer(texte, heure, classe, duree, lignes) {
    const c = $('confirm');
    c.className = 'confirm ' + (classe || '');
    $('confirmTexte').innerHTML = esc(texte) + (heure ? '<span class="h">' + esc(heure) + '</span>' : '') +
      (lignes || []).map((l) => '<span class="rappel">' + esc(l) + '</span>').join('');
    c.hidden = false;
    clearTimeout(confirmer.t);
    confirmer.t = setTimeout(() => { c.hidden = true; }, duree || 3000);
  }

  async function pointer(p) {
    if (etat.verrou) return;
    etat.verrou = true;
    try {
      const m = maintenant(), jour = C.jourISO(m);
      const duJour = (await D.pointages(jour, jour)).filter((x) => x.personneId === p.id);
      if (C.doublon(duJour, m.getTime())) { confirmer('Déjà enregistré il y a un instant, ' + p.nom + '.', '', 'info'); return; }
      const type = C.prochainType(duJour);
      const heure = C.heureDe(m);
      await D.ajouterPointage({ id: D.id(), personneId: p.id, date: jour, heure, type, t: m.getTime() });
      // Message personnel : bonjour (retard du jour et bilan du mois si elle est en retard), ou au revoir
      // (sortie anticipée signalée). Le pointage est déjà enregistré : une erreur ici ne donne qu'un message simple.
      let msg;
      try {
        if (type === 'arrivee') {
          const pts = (await D.pointages(jour.slice(0, 8) + '01', jour)).filter((x) => x.personneId === p.id);
          const dejaSortie = duJour.some((x) => !x.supprime && x.type === 'sortie');
          msg = C.messageArrivee(p.nom, heure, dejaSortie, C.rappelMois(p, pts, etat.absences, etat.r, m));
        } else {
          msg = C.messageSortie(p.nom, heure, C.plagesDu(p, jour, etat.absences, etat.r), etat.r.tolerance);
        }
      } catch (e) {
        msg = type === 'arrivee' ? { titre: 'Bonjour ' + p.nom + ' !', lignes: [], classe: '' } : { titre: 'Au revoir ' + p.nom, lignes: [], classe: 'sortie' };
      }
      confirmer(msg.titre, heure, msg.classe, msg.duree, msg.lignes);
      await dessinerGrille();
    } catch (e) {
      confirmer('Erreur : le pointage n\'a pas été enregistré. Réessayez.', '', 'info', 5000);
    } finally { etat.verrou = false; }
  }

  // Pavé du code à 4 chiffres (si activé et si la personne a un code)
  function demanderCode(p) {
    let saisi = '';
    $('paveNom').textContent = p.nom;
    const maj = () => { $('paveCode').textContent = saisi.padEnd(4, '·').split('').map((c) => (c === '·' ? '·' : '•')).join(' '); };
    maj();
    const t = $('paveTouches');
    t.innerHTML = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', ''].map((k) => '<button data-k="' + k + '"' + (k ? '' : ' disabled style="visibility:hidden"') + '>' + k + '</button>').join('');
    t.onclick = (ev) => {
      const k = ev.target.dataset && ev.target.dataset.k;
      if (!k) return;
      if (k === '⌫') saisi = saisi.slice(0, -1); else if (saisi.length < 4) saisi += k;
      maj();
      if (saisi.length === 4) {
        $('pave').hidden = true;
        if (saisi === p.code) pointer(p); else confirmer('Code incorrect', '', 'info');
      }
    };
    $('paveAnnuler').onclick = () => { $('pave').hidden = true; };
    $('pave').hidden = false;
  }

  $('grille').addEventListener('click', (ev) => {
    const b = ev.target.closest('.nom');
    if (!b) return;
    const p = etat.personnes.find((x) => x.id === b.dataset.id);
    if (!p) return;
    if (etat.r.codes && p.code) demanderCode(p); else pointer(p);
  });
  $('confirm').addEventListener('click', () => { $('confirm').hidden = true; });

  // ---------- Export ----------
  async function fichierExport(debut, fin) {
    const pts = await D.pointages(debut, fin);
    const texte = C.csv(etat.personnes, pts, etat.absences, etat.r, debut, fin, maintenant());
    const nom = 'pointage_' + debut + '_' + fin + '.csv';
    return { nom, blob: new Blob([texte], { type: 'text/csv;charset=utf-8' }) };
  }

  function telecharger(nom, blob) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = nom;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }

  // Envoi en un geste. Le fichier est préparé à l'avance (à chaque minute et après chaque pointage),
  // car l'iPad n'ouvre le partage que s'il est demandé tout de suite après le toucher, sans attente.
  let exportPret = null; // { du, nom, blob, fichier, sujet }
  async function preparerExport(du) {
    if (!du) { exportPret = null; return; }
    const { nom, blob } = await fichierExport(du.debut, du.fin);
    const sujet = 'Pointage du ' + C.dateFr(du.debut) + ' au ' + C.dateFr(du.fin);
    const fichier = typeof File === 'function' ? new File([blob], nom, { type: 'text/csv' }) : null;
    exportPret = { du, nom, blob, fichier, sujet };
  }

  async function marquerEnvoye(du) {
    etat.r.dernierExport = du.fin;
    await D.garderReglages(etat.r);
    exportPret = null;
    majBandeau();
  }

  // Sans partage possible : fichier téléchargé, messagerie ouverte, puis on demande si l'envoi a été fait.
  function envoyerSansPartage(e) {
    telecharger(e.nom, e.blob);
    if (etat.r.email) {
      location.href = 'mailto:' + encodeURIComponent(etat.r.email) + '?subject=' + encodeURIComponent(e.sujet) +
        '&body=' + encodeURIComponent('Fichier à joindre : ' + e.nom + ' (il vient d\'être enregistré dans les téléchargements de la tablette).');
    }
    setTimeout(() => {
      dialogue('<h2>Export de la semaine</h2><p class="aide">Le fichier <b>' + esc(e.nom) + '</b> a été enregistré sur la tablette.' +
        (etat.r.email ? ' Joignez-le au message ouvert dans la messagerie.' : ' Aucune adresse n\'est indiquée dans les réglages.') +
        '</p><p class="aide">Le fichier a-t-il bien été envoyé ?</p>' +
        '<div class="actions"><button class="lien" data-fermer>Pas encore</button><button class="primaire" id="dEnvoye">Oui, envoyé</button></div>');
      $('dEnvoye').onclick = async () => { fermerDialogue(); await marquerEnvoye(e.du); };
    }, 800);
  }

  $('bandeau').addEventListener('click', () => {
    const du = C.exportDu(etat.r, maintenant());
    const e = exportPret;
    if (!du || !e || e.du.debut !== du.debut || e.du.fin !== du.fin) { majBandeau(); return; }
    if (e.fichier && navigator.canShare && navigator.canShare({ files: [e.fichier] })) {
      // appelé sans aucune attente avant : le toucher est encore « frais » pour l'iPad
      navigator.share({ files: [e.fichier], title: e.sujet, text: e.sujet + (etat.r.email ? ' — à envoyer à ' + etat.r.email : '') })
        .then(() => marquerEnvoye(e.du))
        .catch((err) => { if (!err || err.name !== 'AbortError') envoyerSansPartage(e); }); // annulé : le bandeau reste
      return;
    }
    envoyerSansPartage(e);
  });

  // ---------- Mot de passe ----------
  async function empreinte(mdp) {
    const o = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('pointage-cabinet:' + mdp));
    return Array.from(new Uint8Array(o)).map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  let mdpEnCours = null; // fermeture de l'écran du mot de passe ouvert, s'il y en a un
  function fermerMdp() { if (mdpEnCours) mdpEnCours(false); }

  function ecranMdp(mode) { // 'creer' | 'entrer' | 'actuel' (avant un changement) | 'changer'
    fermerMdp();
    return new Promise((resolve) => {
      const creer = mode === 'creer' || mode === 'changer';
      $('mdpTitre').textContent = mode === 'creer' ? 'Bienvenue — mot de passe du responsable' : mode === 'changer' ? 'Nouveau mot de passe'
        : mode === 'actuel' ? 'Mot de passe actuel' : 'Espace responsable';
      $('mdpAide').textContent = mode === 'creer'
        ? 'Ce mot de passe protège l\'historique, les corrections et les réglages. Ne le donnez pas au personnel. 4 caractères au moins.'
        : mode === 'changer' ? '4 caractères au moins.' : '';
      $('mdp2').hidden = !creer; $('mdpAnnuler').hidden = mode === 'creer'; $('mdpOublie').hidden = mode !== 'entrer';
      $('mdp1').value = ''; $('mdp2').value = ''; $('mdpErreur').textContent = '';
      $('mdpOk').textContent = creer ? 'Enregistrer' : 'Entrer';
      $('mdpEcran').hidden = false;
      setTimeout(() => $('mdp1').focus(), 50);
      const finir = (v) => { mdpEnCours = null; $('mdpEcran').hidden = true; $('mdpForm').onsubmit = null; resolve(v); };
      mdpEnCours = finir;
      $('mdpAnnuler').onclick = () => finir(false);
      $('mdpOublie').onclick = () => { finir(false); oubli(); };
      $('mdpForm').onsubmit = async (ev) => {
        ev.preventDefault();
        const a = $('mdp1').value;
        if (creer) {
          if (a.length < 4) { $('mdpErreur').textContent = '4 caractères au moins.'; return; }
          if (a !== $('mdp2').value) { $('mdpErreur').textContent = 'Les deux saisies ne sont pas identiques.'; return; }
          etat.r.mdp = await empreinte(a);
          if (!etat.r.depuis) etat.r.depuis = C.jourISO(maintenant());
          await D.garderReglages(etat.r);
          finir(true);
        } else if ((await empreinte(a)) === etat.r.mdp) finir(true);
        else { $('mdpErreur').textContent = 'Mot de passe incorrect.'; $('mdp1').value = ''; }
      };
    });
  }

  function oubli() {
    dialogue('<h2>Mot de passe oublié</h2><p class="aide">Il n\'existe aucun moyen de le retrouver : sinon, n\'importe qui pourrait modifier les heures. ' +
      'La seule solution est de <b>tout effacer</b> (personnel, pointages, réglages), puis de restaurer une sauvegarde ou de tout ressaisir.</p>' +
      '<p class="aide">Pour confirmer, tapez <b>EFFACER</b> :</p><input id="dEff" autocomplete="off">' +
      '<div class="actions"><button class="lien" data-fermer>Annuler</button><button class="danger" id="dEffOk">Tout effacer</button></div>');
    $('dEffOk').onclick = async () => {
      if ($('dEff').value.trim() !== 'EFFACER') return;
      await D.toutEffacer(); location.reload();
    };
  }

  // ---------- Dialogue générique ----------
  function dialogue(html) {
    $('dialogueCorps').innerHTML = html;
    $('dialogue').hidden = false;
    $('dialogueCorps').querySelectorAll('[data-fermer]').forEach((b) => { b.onclick = fermerDialogue; });
  }
  function fermerDialogue() { $('dialogue').hidden = true; $('dialogueCorps').innerHTML = ''; }

  // ---------- Espace responsable ----------
  // session : change à chaque fermeture de l'espace responsable ; une action commencée avant ne le rouvre jamais.
  let ongletActif = 'jour', minuteurAdmin = null, session = 0, adminOuvert = false;
  const histo = { debut: '', fin: '', personne: '' };
  const ecarts = { debut: '', fin: '' };

  function relancerMinuteur() {
    if (!adminOuvert) return;
    clearTimeout(minuteurAdmin);
    minuteurAdmin = setTimeout(fermerAdmin, INACTIVITE_ADMIN);
  }
  async function ouvrirAdmin() {
    if (!(await ecranMdp('entrer'))) return;
    adminOuvert = true; session++;
    $('admin').hidden = false;
    relancerMinuteur();
    montrer('jour');
  }
  function fermerAdmin() {
    clearTimeout(minuteurAdmin);
    adminOuvert = false; session++;
    fermerMdp();
    $('admin').hidden = true; fermerDialogue();
    dessinerGrille();
  }
  $('roue').addEventListener('click', ouvrirAdmin);
  $('adminFermer').addEventListener('click', fermerAdmin);
  ['click', 'input', 'keydown', 'touchstart'].forEach((t) => $('admin').addEventListener(t, relancerMinuteur, { passive: true }));
  ['click', 'input'].forEach((t) => $('dialogue').addEventListener(t, relancerMinuteur, { passive: true }));
  ['click', 'input', 'keydown'].forEach((t) => $('mdpEcran').addEventListener(t, relancerMinuteur, { passive: true }));
  document.querySelectorAll('.onglets [data-onglet]').forEach((b) => b.addEventListener('click', () => montrer(b.dataset.onglet)));

  async function montrer(o) {
    ongletActif = o;
    document.querySelectorAll('.onglets [data-onglet]').forEach((b) => b.classList.toggle('actif', b.dataset.onglet === o));
    await charger();
    const corps = $('adminCorps');
    if (o === 'jour') corps.innerHTML = await vueJour();
    else if (o === 'histo') corps.innerHTML = await vueHisto();
    else if (o === 'ecarts') corps.innerHTML = await vueEcarts();
    else if (o === 'plan') corps.innerHTML = vuePlanning();
    else if (o === 'perso') corps.innerHTML = vuePerso();
    else if (o === 'cal') corps.innerHTML = vueCal();
    else corps.innerHTML = vueRegl();
    brancher(o);
  }
  const nomDe = (id) => { const p = etat.personnes.find((x) => x.id === id); return p ? p.nom : '?'; };
  const badge = (e) => '<span class="etat ' + e + '">' + LIBELLES[e] + '</span>';

  async function vueJour() {
    const m = maintenant(), jour = C.jourISO(m);
    const pts = await D.pointages(C.ajouterJours(jour, -31), jour);
    let h = '<h3>' + esc(m.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })) + '</h3>';
    const manquantes = [];
    for (const p of etat.personnes) {
      for (let d = C.ajouterJours(jour, -31); d < jour; d = C.ajouterJours(d, 1)) {
        if (C.etatJour(p, d, pts, etat.absences, etat.r, m).etat === 'sortie-manquante') manquantes.push([p, d]);
      }
    }
    if (manquantes.length) {
      h += manquantes.map(([p, d]) => '<div class="alerte">Sortie manquante : <b>' + esc(p.nom) + '</b> le ' + C.dateFr(d) +
        ' — à corriger dans <button class="lien" data-aller="' + d + '|' + esc(p.id) + '">l\'historique</button></div>').join('');
    }
    const actifs = etat.personnes.filter((p) => p.actif);
    if (!actifs.length) return h + '<p class="aide">Aucune personne enregistrée : onglet « Personnel ».</p>';
    h += '<table><tr><th>Nom</th><th>État</th><th>Pointages</th><th>Durée</th></tr>';
    for (const p of actifs) {
      const e = C.etatJour(p, jour, pts, etat.absences, etat.r, m);
      const siens = pts.filter((x) => x.personneId === p.id && x.date === jour && !x.supprime).sort((a, b) => (a.heure < b.heure ? -1 : 1));
      h += '<tr><td>' + esc(p.nom) + '</td><td>' + badge(e.etat) + '</td><td>' +
        siens.map((x) => (x.type === 'arrivee' ? '↘ ' : '↗ ') + x.heure).join(' &nbsp; ') + '</td><td>' + C.dureeTexte(e.minutes) + '</td></tr>';
    }
    return h + '</table>';
  }

  function periodes() {
    const j = C.jourISO(maintenant());
    const s = C.semaineDe(j), sp = C.semaineDe(C.ajouterJours(s.debut, -7));
    const m0 = j.slice(0, 8) + '01';
    const finMois = (d) => { const n = C.ajouterJours(d.slice(0, 8) + '28', 4); return C.ajouterJours(n.slice(0, 8) + '01', -1); };
    const mp = C.ajouterJours(m0, -1).slice(0, 8) + '01';
    return { 'Cette semaine': s, 'Semaine dernière': sp, 'Ce mois': { debut: m0, fin: finMois(m0) }, 'Mois dernier': { debut: mp, fin: finMois(mp) } };
  }

  async function vueHisto() {
    if (!histo.debut) { const s = C.semaineDe(C.jourISO(maintenant())); histo.debut = s.debut; histo.fin = s.fin; }
    const m = maintenant();
    const pts = await D.pointages(histo.debut, histo.fin);
    let h = '<div class="ligne">' + Object.keys(periodes()).map((k) => '<button class="secondaire" data-periode="' + k + '">' + k + '</button>').join('') + '</div>' +
      '<div class="ligne"><label>Du <input type="date" id="hDebut" value="' + histo.debut + '"></label>' +
      '<label>au <input type="date" id="hFin" value="' + histo.fin + '"></label>' +
      '<select id="hPers"><option value="">Tout le personnel</option>' +
      etat.personnes.map((p) => '<option value="' + esc(p.id) + '"' + (histo.personne === p.id ? ' selected' : '') + '>' + esc(p.nom) + (p.actif ? '' : ' (retiré)') + '</option>').join('') +
      '</select><button class="primaire" id="hExport">Exporter cette période</button></div>';
    if (histo.debut > histo.fin) return h + '<p class="erreur">La date de début est après la date de fin.</p>';
    const liste = etat.personnes.filter((p) => (!histo.personne || p.id === histo.personne) &&
      (p.actif || pts.some((x) => x.personneId === p.id && !x.supprime)));
    for (const p of liste) {
      h += '<h3>' + esc(p.nom) + '</h3><table><tr><th>Jour</th><th>État</th><th>Pointages (toucher pour corriger)</th><th>Durée</th></tr>';
      let total = 0;
      for (let d = histo.debut; d <= histo.fin; d = C.ajouterJours(d, 1)) {
        const e = C.etatJour(p, d, pts, etat.absences, etat.r, m);
        const tous = pts.filter((x) => x.personneId === p.id && x.date === d).sort((a, b) => (a.heure < b.heure ? -1 : 1));
        if (e.etat === 'non-prevu' && !tous.length) continue;
        total += e.minutes;
        const jd = C.versDate(d);
        h += '<tr><td>' + JOURS[jd.getDay()] + ' ' + C.dateFr(d) + '</td><td>' + badge(e.etat) + '</td><td>' +
          tous.map((x) => x.supprime
            ? '<span class="note">supprimé (' + (x.correction && x.correction.avant ? x.correction.avant.heure : '') + ')</span> '
            : '<button class="pt' + (x.correction ? ' corrige' : '') + '" data-pt="' + esc(x.id) + '">' + (x.type === 'arrivee' ? '↘ ' : '↗ ') + x.heure + '</button>' +
              (x.correction ? '<span class="note">' + texteCorrection(x) + '</span>' : '')).join('') +
          '<button class="pt ajout" data-ajout="' + d + '|' + esc(p.id) + '">+ ajouter</button></td><td>' + C.dureeTexte(e.minutes) + '</td></tr>';
      }
      h += '<tr class="total"><td colspan="3">Total de la période</td><td>' + C.dureeTexte(total) + '</td></tr></table>';
    }
    return h;
  }
  // ---------- Retards, absences, heures supplémentaires ----------
  async function vueEcarts() {
    if (!ecarts.debut) { const s = C.semaineDe(C.jourISO(maintenant())); ecarts.debut = s.debut; ecarts.fin = s.fin; }
    const m = maintenant();
    let h = '<div class="ligne">' + Object.keys(periodes()).map((k) => '<button class="secondaire" data-periode="' + k + '">' + k + '</button>').join('') + '</div>' +
      '<div class="ligne"><label>Du <input type="date" id="eDebut" value="' + ecarts.debut + '"></label>' +
      '<label>au <input type="date" id="eFin" value="' + ecarts.fin + '"></label>' +
      '<button class="primaire" id="eExport">Exporter cette période</button></div>' +
      '<p class="aide">D\'après le planning (onglet « Planning »). Heures sup. : temps passé après la fin de la journée prévue, ou toute une journée travaillée non prévue.</p>';
    if (ecarts.debut > ecarts.fin) return h + '<p class="erreur">La date de début est après la date de fin.</p>';
    const pts = (await D.pointages(ecarts.debut, ecarts.fin)).filter((x) => !x.supprime);
    const liste = etat.personnes.filter((p) => p.actif || pts.some((x) => x.personneId === p.id));
    if (!liste.length) return h + '<p class="aide">Aucune personne enregistrée : onglet « Personnel ».</p>';
    const bilans = liste.map((p) => {
      const jours = [];
      const t = { nb: 0, retard: 0, absJ: 0, absMin: 0, sup: 0 };
      for (let d = ecarts.debut; d <= ecarts.fin; d = C.ajouterJours(d, 1)) {
        if (!p.actif && !pts.some((x) => x.personneId === p.id && x.date === d)) continue;
        const b = C.bilanJour(p, d, pts, etat.absences, etat.r, m);
        t.nb += b.retards.length; t.retard += b.retard; t.absMin += b.absenceMin; t.sup += b.sup; if (b.journee) t.absJ++;
        if (b.arriveeManquante) t.aVerifier = (t.aVerifier || 0) + 1;
        if (b.retard || b.journee || b.absences.length || b.sup || b.arriveeManquante) jours.push([d, b]);
      }
      return { p, t, jours };
    });
    const v = (min, cls) => (min ? '<span class="' + cls + '">' + C.dureeTexte(min) + '</span>' : '—');
    h += '<h3>Résumé</h3><table><tr><th>Nom</th><th>Retards</th><th>Durée des retards</th><th>Absences</th><th>Heures sup.</th></tr>' +
      bilans.map(({ p, t }) => '<tr><td>' + esc(p.nom) + '</td><td class="chiffre">' + (t.nb || '—') + '</td><td class="chiffre">' + v(t.retard, 'retard') +
        '</td><td class="chiffre">' + (t.absJ || t.absMin ? '<span class="abs">' + esc(C.absenceTotal(t.absJ, t.absMin)) + '</span>' : '—') +
        '</td><td class="chiffre">' + v(t.sup, 'sup') + '</td></tr>').join('') + '</table>';
    const aVerifier = bilans.filter(({ t }) => t.aVerifier);
    if (aVerifier.length) h += '<div class="alerte">Arrivée manquante (sortie sans arrivée) : ' + aVerifier.map(({ p, t }) => esc(p.nom) + ' (' + t.aVerifier + ' jour' + (t.aVerifier > 1 ? 's' : '') + ')').join(', ') +
      ' — ces journées ne sont pas jugées tant que l’arrivée n’est pas ajoutée dans l’historique.</div>';
    for (const { p, jours } of bilans) {
      if (!jours.length) continue;
      h += '<h3>' + esc(p.nom) + '</h3><table><tr><th>Jour</th><th>Pointages</th><th>Retard</th><th>Absence</th><th>Heures sup.</th></tr>';
      for (const [d, b] of jours) {
        const siens = pts.filter((x) => x.personneId === p.id && x.date === d).sort((a, c) => (a.heure < c.heure ? -1 : 1));
        h += '<tr><td>' + JOURS[C.versDate(d).getDay()] + ' ' + C.dateFr(d) + '</td><td class="chiffre">' +
          (siens.map((x) => (x.type === 'arrivee' ? '↘ ' : '↗ ') + x.heure).join(' &nbsp; ') || '—') + '</td><td class="chiffre">' +
          (b.retard ? '<span class="retard">' + C.dureeTexte(b.retard) + '</span> <span class="aide">(' + b.retards.map((x) => 'arrivée ' + x.arrivee + ' au lieu de ' + x.debut).join(', ') + ')</span>' : '—') +
          '</td><td class="chiffre">' + (b.arriveeManquante ? '<span class="retard">arrivée manquante — à corriger dans l’historique</span>'
            : b.journee || b.absences.length ? '<span class="abs">' + esc(C.absenceTexte(b)) + '</span>' : '—') +
          '</td><td class="chiffre">' + v(b.sup, 'sup') + '</td></tr>';
      }
      h += '</table>';
    }
    return h;
  }

  // ---------- Planning du cabinet ----------
  function vuePlanning(planning) {
    const pl = planning || etat.r.planning;
    const champ = (j, i, k) => '<input type="time" data-pl="' + j + '|' + i + '|' + k + '" value="' + ((pl[j][i] || [])[k] || '') + '">';
    return '<h3>Horaires du cabinet</h3><p class="aide">Chaque personne suit ces horaires les jours cochés dans sa fiche (onglet « Personnel »). Laissez une plage vide si elle n\'existe pas ; un jour sans plage est un jour fermé.</p>' +
      '<table class="planning"><tr><th>Jour</th><th>Matin (ou journée)</th><th>Après-midi (si coupure)</th></tr>' +
      ORDRE_JOURS.map((j) => '<tr><td>' + JOURS_LONGS[j].replace(/^./, (c) => c.toUpperCase()) + '</td><td>' + champ(j, 0, 0) + ' à ' + champ(j, 0, 1) +
        '</td><td>' + champ(j, 1, 0) + ' à ' + champ(j, 1, 1) + '</td></tr>').join('') + '</table>' +
      '<h3>Tolérance</h3><div class="carte"><div class="ligne"><label>Un retard ou une absence de <input type="number" id="plTol" min="0" max="120" step="1" style="width:90px" value="' + (etat.r.tolerance || 0) + '"> minutes ou moins n\'est pas compté.</label></div></div>' +
      '<div class="ligne"><button class="primaire" id="plGarder">Enregistrer le planning</button><button class="secondaire" id="plDefaut">Remettre les horaires de départ</button><span id="plMsg" class="aide"></span></div>';
  }
  function lirePlanning() {
    const pl = [[], [], [], [], [], [], []];
    for (const j of ORDRE_JOURS) {
      for (const i of [0, 1]) {
        const a = document.querySelector('[data-pl="' + j + '|' + i + '|0"]').value, b = document.querySelector('[data-pl="' + j + '|' + i + '|1"]').value;
        if (!a && !b) continue;
        if (!a || !b) return { erreur: JOURS_LONGS[j] + ' : indiquez le début et la fin de la plage, ou laissez les deux vides.' };
        pl[j].push([a, b]);
      }
      if (pl[j].some(([a, b]) => a >= b)) return { erreur: JOURS_LONGS[j] + ' : la fin d\'une plage doit être après son début.' };
      if (pl[j].length === 2 && pl[j][0][1] > pl[j][1][0]) return { erreur: JOURS_LONGS[j] + ' : l\'après-midi doit commencer après la fin du matin.' };
    }
    return C.planningValable(pl) ? { pl } : { erreur: 'Vérifiez les heures.' };
  }

  function texteCorrection(x) {
    const le = new Date(x.correction.le).toLocaleDateString('fr-FR');
    const av = x.correction.avant;
    return ' corrigé le ' + le + (av ? ' (avant : ' + (av.type === 'arrivee' ? 'arrivée ' : 'sortie ') + av.heure + ')' : ' (ajouté)') + ' ';
  }

  function dialoguePointage(titre, heure, type, avecSuppr) {
    return new Promise((resolve) => {
      dialogue('<h2>' + esc(titre) + '</h2><div class="ligne"><input type="time" id="dH" value="' + heure + '">' +
        '<select id="dT"><option value="arrivee"' + (type === 'arrivee' ? ' selected' : '') + '>Arrivée</option>' +
        '<option value="sortie"' + (type === 'sortie' ? ' selected' : '') + '>Sortie</option></select></div><p class="erreur" id="dErr"></p>' +
        '<div class="actions">' + (avecSuppr ? '<button class="danger" id="dSuppr">Supprimer</button>' : '') +
        '<button class="lien" data-fermer>Annuler</button><button class="primaire" id="dOk">Enregistrer</button></div>');
      $('dialogueCorps').querySelector('[data-fermer]').onclick = () => { fermerDialogue(); resolve(undefined); };
      $('dOk').onclick = () => {
        if (!/^\d\d:\d\d$/.test($('dH').value)) { $('dErr').textContent = 'Indiquez une heure.'; return; }
        const v = { heure: $('dH').value, type: $('dT').value }; fermerDialogue(); resolve(v);
      };
      if (avecSuppr) $('dSuppr').onclick = () => { fermerDialogue(); resolve(null); };
    });
  }

  function vuePerso() {
    let h = '<h3>Ajouter une personne</h3><div class="carte">' + formPersonne({ id: '', nom: '', jours: [1, 2, 3, 4, 5], code: null, actif: true }) + '</div>';
    if (etat.personnes.length) h += '<h3>Personnel</h3>';
    for (const p of etat.personnes) {
      h += '<div class="carte' + (p.actif ? '' : ' inactif') + '">' + formPersonne(p) + '</div>';
    }
    return h;
  }
  function formPersonne(p) {
    const k = p.id || 'nouveau';
    return '<div class="ligne" data-personne="' + esc(k) + '"><input class="pNom" placeholder="Prénom et nom" value="' + esc(p.nom) + '">' +
      '<span class="jours">' + ORDRE_JOURS.map((j) => '<label><input type="checkbox" class="pJour" value="' + j + '"' + (p.jours.includes(j) ? ' checked' : '') + '>' + JOURS[j] + '</label>').join(' ') + '</span>' +
      '<input class="pCode" inputmode="numeric" maxlength="4" size="6" placeholder="Code" value="' + esc(p.code || '') + '">' +
      '<button class="primaire" data-garder="' + esc(k) + '">' + (p.id ? 'Enregistrer' : 'Ajouter') + '</button>' +
      (p.id ? '<button class="secondaire" data-actif="' + esc(p.id) + '">' + (p.actif ? 'Retirer' : 'Réactiver') + '</button>' : '') +
      '<span class="erreur pErr"></span></div>';
  }

  function vueCal() {
    const opts = '<option value="">Cabinet fermé (tout le monde)</option>' +
      etat.personnes.filter((p) => p.actif).map((p) => '<option value="' + esc(p.id) + '">Congé : ' + esc(p.nom) + '</option>').join('');
    const j = C.jourISO(maintenant());
    let h = '<h3>Ajouter une fermeture ou un congé</h3><div class="carte"><div class="ligne"><select id="aQui">' + opts + '</select>' +
      '<label>du <input type="date" id="aDebut" value="' + j + '"></label><label>au <input type="date" id="aFin" value="' + j + '"></label>' +
      '<input id="aMotif" placeholder="Motif (férié, vacances…)"><button class="primaire" id="aAjout">Ajouter</button><span class="erreur" id="aErr"></span></div></div>';
    const liste = etat.absences.slice().sort((a, b) => (a.debut < b.debut ? 1 : -1));
    if (liste.length) {
      h += '<h3>Fermetures et congés</h3><table><tr><th>Qui</th><th>Du</th><th>Au</th><th>Motif</th><th></th></tr>' +
        liste.map((a) => '<tr><td>' + (a.personneId ? esc(nomDe(a.personneId)) : '<b>Cabinet fermé</b>') + '</td><td>' + C.dateFr(a.debut) + '</td><td>' +
          C.dateFr(a.fin) + '</td><td>' + esc(a.motif || '') + '</td><td><button class="lien" data-retirer="' + esc(a.id) + '">Retirer</button></td></tr>').join('') + '</table>';
    }
    return h;
  }

  function vueRegl() {
    const r = etat.r;
    return '<h3>Export de chaque semaine</h3><div class="carte">' +
      '<div class="ligne"><label>Adresse e-mail <input type="email" id="rEmail" size="30" value="' + esc(r.email) + '"></label></div>' +
      '<div class="ligne"><label>Jour de l\'export <select id="rJour">' + ORDRE_JOURS.map((j) => '<option value="' + j + '"' + (r.jourExport === j ? ' selected' : '') + '>' + JOURS_LONGS[j] + '</option>').join('') + '</select></label>' +
      '<label>Heure de fermeture <input type="time" id="rFerm" value="' + esc(r.fermeture) + '"></label></div>' +
      '<p class="aide">Après l\'heure de fermeture, une personne attendue qui n\'a pas pointé est notée absente. Le jour de l\'export, un bandeau propose d\'envoyer le fichier de la semaine.</p></div>' +
      '<h3>Codes du personnel</h3><div class="carte"><div class="ligne"><label><input type="checkbox" id="rCodes"' + (r.codes ? ' checked' : '') + '> Demander le code à 4 chiffres de chaque personne (codes à saisir dans l\'onglet « Personnel »)</label></div></div>' +
      '<div class="ligne"><button class="primaire" id="rGarder">Enregistrer les réglages</button><span id="rOk" class="aide"></span></div>' +
      '<h3>Mot de passe</h3><div class="carte"><button class="secondaire" id="rMdp">Changer le mot de passe</button></div>' +
      '<h3>Sauvegarde</h3><div class="carte"><p class="aide">Les pointages ne sont gardés que dans cette tablette. Téléchargez une sauvegarde de temps en temps et rangez-la ailleurs (ordinateur, clé, e-mail).</p>' +
      '<div class="ligne"><button class="secondaire" id="rSauver">Télécharger une sauvegarde</button>' +
      '<label class="secondaire">Restaurer une sauvegarde… <input type="file" id="rRestaurer" accept=".json,application/json" hidden></label></div></div>' +
      '<h3>Tout effacer</h3><div class="carte"><div class="ligne"><input id="rEff" placeholder="Tapez EFFACER" autocomplete="off"><button class="danger" id="rEffOk">Tout effacer</button></div></div>';
  }

  function brancher(o) {
    const corps = $('adminCorps');
    if (o === 'jour') {
      corps.querySelectorAll('[data-aller]').forEach((b) => b.onclick = () => {
        const [d, id] = b.dataset.aller.split('|');
        const s = C.semaineDe(d); histo.debut = s.debut; histo.fin = s.fin; histo.personne = id; montrer('histo');
      });
    }
    if (o === 'histo') {
      const per = periodes();
      corps.querySelectorAll('[data-periode]').forEach((b) => b.onclick = () => { Object.assign(histo, per[b.dataset.periode]); montrer('histo'); });
      $('hDebut').onchange = () => { if ($('hDebut').value) { histo.debut = $('hDebut').value; montrer('histo'); } };
      $('hFin').onchange = () => { if ($('hFin').value) { histo.fin = $('hFin').value; montrer('histo'); } };
      $('hPers').onchange = () => { histo.personne = $('hPers').value; montrer('histo'); };
      $('hExport').onclick = async () => { if (histo.debut <= histo.fin) { const f = await fichierExport(histo.debut, histo.fin); telecharger(f.nom, f.blob); } };
      corps.querySelectorAll('[data-pt]').forEach((b) => b.onclick = async () => {
        const pts = await D.pointages(histo.debut, histo.fin);
        const x = pts.find((y) => y.id === b.dataset.pt);
        if (!x) return;
        const v = await dialoguePointage('Corriger le pointage de ' + nomDe(x.personneId) + ' (' + C.dateFr(x.date) + ')', x.heure, x.type, true);
        if (v === undefined) return;
        await D.corrigerPointage(x.id, v);
        montrer('histo');
      });
      corps.querySelectorAll('[data-ajout]').forEach((b) => b.onclick = async () => {
        const [d, id] = b.dataset.ajout.split('|');
        const v = await dialoguePointage('Ajouter un pointage oublié — ' + nomDe(id) + ' (' + C.dateFr(d) + ')', '', 'sortie', false);
        if (!v) return;
        const [a, mo, j] = d.split('-').map(Number), [hh, mm] = v.heure.split(':').map(Number);
        await D.ajouterPointage({ id: D.id(), personneId: id, date: d, heure: v.heure, type: v.type,
          t: new Date(a, mo - 1, j, hh, mm).getTime(), correction: { le: Date.now(), avant: null } });
        montrer('histo');
      });
    }
    if (o === 'ecarts') {
      const per = periodes();
      corps.querySelectorAll('[data-periode]').forEach((b) => b.onclick = () => { Object.assign(ecarts, per[b.dataset.periode]); montrer('ecarts'); });
      $('eDebut').onchange = () => { if ($('eDebut').value) { ecarts.debut = $('eDebut').value; montrer('ecarts'); } };
      $('eFin').onchange = () => { if ($('eFin').value) { ecarts.fin = $('eFin').value; montrer('ecarts'); } };
      $('eExport').onclick = async () => { if (ecarts.debut <= ecarts.fin) { const f = await fichierExport(ecarts.debut, ecarts.fin); telecharger(f.nom, f.blob); } };
    }
    if (o === 'plan') {
      $('plGarder').onclick = async () => {
        const res = lirePlanning();
        const tol = Number($('plTol').value);
        if (res.erreur) { $('plMsg').className = 'erreur'; $('plMsg').textContent = res.erreur; return; }
        if (!Number.isInteger(tol) || tol < 0 || tol > 120) { $('plMsg').className = 'erreur'; $('plMsg').textContent = 'Tolérance : un nombre de minutes entre 0 et 120.'; return; }
        etat.r.planning = res.pl; etat.r.tolerance = tol;
        await D.garderReglages(etat.r);
        $('plMsg').className = 'aide'; $('plMsg').textContent = 'Planning enregistré.';
      };
      $('plDefaut').onclick = () => {
        if (!confirm('Remettre les horaires de départ (lundi à jeudi 9:00–17:00, vendredi 9:00–12:30 et 14:00–18:30, samedi 9:00–13:30) ? Il faudra ensuite enregistrer.')) return;
        const t = $('plTol').value; $('adminCorps').innerHTML = vuePlanning(C.PLANNING_DEFAUT); $('plTol').value = t; brancher('plan');
        $('plMsg').textContent = 'Horaires de départ remis : touchez « Enregistrer le planning ».';
      };
    }
    if (o === 'perso') {
      corps.querySelectorAll('[data-garder]').forEach((b) => b.onclick = async () => {
        const l = b.closest('[data-personne]'), k = b.dataset.garder;
        const nom = l.querySelector('.pNom').value.trim(), code = l.querySelector('.pCode').value.trim();
        const jours = Array.from(l.querySelectorAll('.pJour:checked')).map((c) => Number(c.value));
        const err = l.querySelector('.pErr');
        if (!nom) { err.textContent = 'Indiquez un nom.'; return; }
        if (code && !/^\d{4}$/.test(code)) { err.textContent = 'Le code doit faire 4 chiffres.'; return; }
        const ancien = etat.personnes.find((p) => p.id === k);
        await D.garderPersonne({ id: ancien ? ancien.id : D.id(), nom, jours, code: code || null, actif: ancien ? ancien.actif : true });
        montrer('perso');
      });
      corps.querySelectorAll('[data-actif]').forEach((b) => b.onclick = async () => {
        const p = etat.personnes.find((x) => x.id === b.dataset.actif);
        if (p.actif && !confirm('Retirer ' + p.nom + ' de l\'écran de pointage ? Son historique est gardé.')) return;
        p.actif = !p.actif; await D.garderPersonne(p); montrer('perso');
      });
    }
    if (o === 'cal') {
      $('aAjout').onclick = async () => {
        const debut = $('aDebut').value, fin = $('aFin').value;
        if (!debut || !fin || debut > fin) { $('aErr').textContent = 'Vérifiez les dates.'; return; }
        await D.garderAbsence({ id: D.id(), personneId: $('aQui').value || null, debut, fin, motif: $('aMotif').value.trim() });
        montrer('cal');
      };
      corps.querySelectorAll('[data-retirer]').forEach((b) => b.onclick = async () => { await D.retirerAbsence(b.dataset.retirer); montrer('cal'); });
    }
    if (o === 'regl') {
      $('rGarder').onclick = async () => {
        etat.r.email = $('rEmail').value.trim(); etat.r.jourExport = Number($('rJour').value);
        etat.r.fermeture = $('rFerm').value || '19:00'; etat.r.codes = $('rCodes').checked;
        await D.garderReglages(etat.r); $('rOk').textContent = 'Réglages enregistrés.';
      };
      $('rMdp').onclick = async () => {
        const s = session;
        $('admin').hidden = true;
        // l'ancien mot de passe d'abord ; l'espace ne se rouvre que si la même session est toujours ouverte
        if (await ecranMdp('actuel') && s === session) await ecranMdp('changer');
        if (s === session && adminOuvert) { $('admin').hidden = false; relancerMinuteur(); }
      };
      $('rSauver').onclick = async () => {
        const s = await D.sauvegarde();
        telecharger('sauvegarde-pointage_' + C.jourISO(maintenant()) + '.json', new Blob([JSON.stringify(s)], { type: 'application/json' }));
      };
      $('rRestaurer').onchange = async (ev) => {
        const f = ev.target.files[0]; if (!f) return;
        try {
          const s = JSON.parse(await f.text());
          if (!confirm('Remplacer toutes les données de la tablette par cette sauvegarde (du ' + new Date(s.le).toLocaleDateString('fr-FR') + ') ?')) return;
          await D.restaurer(s);
          alert('Sauvegarde restaurée. Le mot de passe est celui de la sauvegarde.');
          location.reload();
        } catch (e) { alert(e.message || 'Fichier illisible.'); }
      };
      $('rEffOk').onclick = async () => {
        if ($('rEff').value.trim() !== 'EFFACER') { alert('Tapez EFFACER pour confirmer.'); return; }
        await D.toutEffacer(); location.reload();
      };
    }
  }

  // ---------- Démarrage ----------
  async function demarrer() {
    await D.ouvrir();
    await charger();
    if (!etat.r.mdp) await ecranMdp('creer');
    await dessinerGrille();
    setInterval(async () => {
      const m = maintenant();
      if (C.heureDe(m) === etat.minute) return;
      etat.minute = C.heureDe(m);
      if (!$('admin').hidden) return;
      await charger();
      await dessinerGrille(); // change aussi de jour à minuit
    }, 5000);
  }
  window.APP = { demarrer, _etat: etat, _dessiner: dessinerGrille };
  demarrer().catch((e) => { document.body.innerHTML = '<p class="vide">Impossible d\'ouvrir les données de la tablette : ' + esc(e.message) + '</p>'; });
})();
