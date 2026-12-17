'use strict';
// v1540 — DEVIS GROUPÉ À PARTIR D'UNE SÉLECTION DE DEVIS : « message d'incident ».
// Ben : « quand je fais une sélection multiple ça ne fonctionne pas ça met un message d'incident ».
//
// CAUSE : dans devisGroupeGenerate, la section DEVIS appelait `cautionRowHtml(lignes, o)` alors que la
// variable de cette section est `d` (le devis) — `o` n'existe que dans la section COMMANDES, d'où la
// ligne avait été copiée au câblage de la caution (v1492). ReferenceError « o is not defined » dès
// qu'un devis était sélectionné : la sélection multiple (qui ne contient QUE des devis) échouait
// toujours. Reproduit dans Chromium sur V1539, disparu sur V1540.
// Le test v1492 comptait les appels `cautionRowHtml(lignes, [do])` : un comptage textuel ne peut pas
// voir qu'une variable n'existe pas. CETTE suite EXÉCUTE la fonction, avec seulement les dépendances
// qu'elle a le droit d'utiliser : une variable inconnue lève une erreur ici aussi.
//
// AU PASSAGE : le document s'ouvrait dans une fenêtre window.open — sur l'iPhone, une app installée
// l'ouvre mal, et l'impression n'y passe pas (iOS 27, v1535). Il s'ouvre désormais dans l'aperçu de
// l'app (PDF + partage sur iPhone, mail), comme les devis et factures.
//
// Vérifié aussi dans Chromium sans tête, app complète : Devis & Factures → 2 cases cochées → « Grouper
// la sélection » → « Générer » → aperçu ouvert, 2 sections, total 140 € ; mixte devis + commande → 100 €.
const { APP } = require('./_extract');
let pass = 0, fail = 0; const failures = [];
function check(l, c){ if(c){ pass++; } else { fail++; failures.push(l); } }
const fn = m => { const i = APP.indexOf(m); if(i < 0) return ''; const j = APP.indexOf('\n}\n', i); return APP.slice(i, j + 3); };
const src = fn('async function devisGroupeGenerate(');
check('0. devisGroupeGenerate retrouvée', src.length > 2000);

// Exécution réelle avec un environnement minimal.
async function generer(devisDocs, orders){
  const out = { apercu: null, ouverts: 0, toasts: [], mail: null };
  const deps = {
    _devisGroupeCtx: { devisIds: devisDocs.map(d => d.id), orderIds: orders.map(o => o.id) },
    factGetEmetteur: () => ({ nom:'Sensations Macarons', siret:'123', adresse:'1 rue', exploitant:'Ben' }),
    factEmetteurForm: () => {}, toast: m => out.toasts.push(m),
    db: { documents: { get: async id => devisDocs.find(d => d.id === id) || null },
          orders: { get: async id => orders.find(o => o.id === id) || null },
          clients: { toArray: async () => [{ id: 1, nom: 'Mairie' }] } },
    money2: x => Math.round((+x||0)*100)/100,
    lineTotalStored: ln => +ln.montantHT || 0,
    factRowsHtml: (l, brut) => l.map(ln => `<tr><td>${ln.libelle}</td><td class="mt">${ln.montantHT}</td></tr>`).join(''),
    cautionRowHtml: (l, ctx) => { if(ctx == null) throw new Error('contexte absent'); return ''; },
    cmdEventBadge: () => '', factPersoLigne: () => '', factLogoLignes: () => '', factPersoBox: () => '',
    orderToLines: o => o.lignes || [], persoMontant: () => 0, logoMontantPour: () => 0, forfaitCreationPour: () => 0,
    docRabaisTotal: () => ({ rabais:0, brutAbsolu:0, pct:0 }),
    euro: n => (Math.round((+n||0)*100)/100).toFixed(2).replace('.', ',') + ' €',
    esc: s => String(s == null ? '' : s), fmtDate: d => d || '', orderNumber: o => '2026-' + String(o.id).padStart(3, '0'),
    today: () => '2026-11-27', FACT_STYLE: '', FACT_LOGO: '', factRibAvisCol: () => '',
    closeModal: () => {}, _docSel: new Set([1, 2]), docUpdateSelBar: () => {},
    _prepDocPdfMail: (h, lib, c, mt, opts) => { out.mail = { lib, mt, opts }; },
    _docMailBtns: () => '<button>mail</button>',
    openPrintView: (html, opts) => { out.apercu = { html, opts }; },
    history: { state: null }, window: { open: () => { out.ouverts++; return null; }, addEventListener(){}, removeEventListener(){} },
  };
  const noms = Object.keys(deps);
  const run = new Function(...noms, src + '\nreturn devisGroupeGenerate();');
  await run(...noms.map(k => deps[k]));
  return out;
}

(async () => {
  const devis = [
    { id: 1, type:'devis', numero:'DEV-A', date:'2026-11-27', clientId:1, montant:120, lignes:[{ libelle:'A', montantHT:120 }] },
    { id: 2, type:'devis', numero:'DEV-B', date:'2026-11-27', clientId:1, montant:80, lignes:[{ libelle:'B', montantHT:80 }] },
  ];
  const cmd = [{ id: 7, date:'2026-11-20', clientId:1, montant:40, lignes:[{ libelle:'X', montantHT:40 }] }];

  // ── A. Sélection de devis seuls (le cas de Ben) ──
  let r, err = null;
  try { r = await generer(devis, []); } catch(e){ err = e; }
  check('A. sélection de 2 devis : plus d\'erreur (« o is not defined »)', !err);
  check('A. les 2 devis dans le document, total 200 €', !!r && /Devis DEV-A/.test(r.apercu.html) && /Devis DEV-B/.test(r.apercu.html) && /Total groupé \(indicatif\)<\/span><span>200,00 €/.test(r.apercu.html));
  check('A. la caution reçoit le DEVIS comme contexte (pas une variable inexistante)', !err);

  // ── B. Mixte devis + commande, commande seule ──
  let r2 = null, err2 = null;
  try { r2 = await generer([devis[0]], cmd); } catch(e){ err2 = e; }
  check('B. devis + commande : généré, total 160 €', !err2 && /Commande 2026-007/.test(r2.apercu.html) && /200|160,00 €/.test(r2.apercu.html) && /Total groupé \(indicatif\)<\/span><span>160,00 €/.test(r2.apercu.html));
  let r3 = null, err3 = null;
  try { r3 = await generer([], cmd); } catch(e){ err3 = e; }
  check('B. commande seule : généré', !err3 && /Commande 2026-007/.test(r3.apercu.html));

  // ── C. Affichage dans l'app ──
  check('C. ouvert dans l\'aperçu de l\'app (PDF/partage sur iPhone), plus de window.open', r && r.ouverts === 0 && !!r.apercu && !/window\.open\(/.test(src));
  check('C. titre de l\'aperçu = nom du PDF « Devis groupé DEVIS-GRP-… »', r && /^Devis groupé DEVIS-GRP-20261127-\d{4}$/.test(r.apercu.opts.title));
  check('C. boutons mail présents, message préparé sans mention d\'acompte (document non engageant)', r && /mail/.test(r.apercu.opts.extraButtons) && r.mail && r.mail.opts.acompteMention === false && r.mail.mt === 200);
  check('C. aperçu ouvert APRÈS le retour d\'historique de la modale (sinon refermé aussitôt)', src.indexOf("addEventListener('popstate', fin)") > 0 && src.indexOf("addEventListener('popstate', fin)") < src.indexOf('openPrintView('));

  // ── D. Garde-fou général : plus aucune section qui passe une variable d'une autre section ──
  const secDevis = src.slice(src.indexOf('const sectionsDevis = devisSel.map(d=>{'), src.indexOf('const sectionsOrders'));
  check('D. section devis : aucune référence à `o`', secDevis.length > 200 && !/[^\w.'"`]o[.,)\]]/.test(secDevis));

  // ── E. Livraison ──
  check('E. APP_VERSION >= v1540', (m => !!m && +m[1] >= 1540)(APP.match(/const APP_VERSION = 'v(\d+)';/)));
  const SW = require('fs').readFileSync(require('path').join(__dirname, '..', 'service-worker.js'), 'utf8');
  check('E. cache du service worker incrémenté (>= v570)', (m => !!m && +m[1] >= 570)(SW.match(/const CACHE = 'sm-iphone-v(\d+)'/)));

  console.log(`v1540 — ${pass} assertions OK, ${fail} en échec`);
  if(fail){ failures.forEach(x => console.log('  ✗ ' + x)); process.exit(1); }
})();
