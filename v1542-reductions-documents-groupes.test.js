'use strict';
// v1542 — LES RÉDUCTIONS EN VERT, AUSSI SUR LE DEVIS GROUPÉ.
// Ben : « Je veux que les réductions indiquées en vert sur chaque devis/facture soient clairement
// indiquées aussi sur le document généré lors de devis/facture groupé. »
// Constat : la facture (seule ou groupée) les affichait déjà — par commande « Total commande sans
// réduction » + « Total des remises (−x %) » en vert, et au pied « Total avant réductions » + « Total des
// remises » en vert. Le DEVIS GROUPÉ n'en montrait aucune sur ses sections DEVIS, et aucune au pied.
// Correctif : mêmes lignes, même règle « tarif pro » que la facture (v1519), sommes sur tout le document.
// Au passage : le devis seul imprimait « Rabais totalAffiche consenti » (nom de variable) → « Rabais total
// consenti » ; pourcentages en virgule (« 8,2 % », pas « 8.2 % ») ; bloc des totaux jamais coupé
// entre deux pages (le total se retrouvait seul en haut de la page 2).
//
// Vérifié aussi dans Chromium sans tête, app complète : 3 devis (−20 €, aucune, −15 € tarif pro) +
// 1 commande (−10 €) → 3 lignes vertes dans les sections, pied « Total avant réductions 550 € » et
// « Total des remises (dont remise tarif pro) (−8,2 %) −45 € », total 505 € ; rendu A4 contrôlé.
const { APP } = require('./_extract');
let pass = 0, fail = 0; const failures = [];
function check(l, c){ if(c){ pass++; } else { fail++; failures.push(l); } }
const fn = m => { const i = APP.indexOf(m); if(i < 0) return ''; const j = APP.indexOf('\n}\n', i); return APP.slice(i, j + 3); };
const src = fn('async function devisGroupeGenerate(');
const libelleRemise = new Function('money2', fn('function libelleRemise(') + '\nreturn libelleRemise;')(x => Math.round((+x||0)*100)/100);

async function generer(devisDocs, orders){
  const out = {};
  const money2 = x => Math.round((+x||0)*100)/100;
  const brut = l => l.reduce((s, ln) => s + (+ln.montantHT||0), 0);
  const deps = {
    _devisGroupeCtx: { devisIds: devisDocs.map(d => d.id), orderIds: orders.map(o => o.id) },
    factGetEmetteur: () => ({ nom:'SM', siret:'1', adresse:'a' }), factEmetteurForm: () => {}, toast: () => {},
    db: { documents: { get: async id => devisDocs.find(d => d.id === id) || null }, orders: { get: async id => orders.find(o => o.id === id) || null }, clients: { toArray: async () => [] } },
    money2, lineTotalStored: ln => +ln.montantHT||0,
    factRowsHtml: l => l.map(ln => `<tr><td>${ln.libelle}</td></tr>`).join(''), cautionRowHtml: (l, c) => { if(c == null) throw new Error('ctx'); return ''; },
    cmdEventBadge: () => '', factPersoLigne: () => '', factLogoLignes: () => '', factPersoBox: () => '',
    orderToLines: o => o.lignes || [], persoMontant: () => 0, logoMontantPour: () => 0, forfaitCreationPour: () => 0,
    // Même contrat que l'app : brut absolu, rabais = brut − net, pourcentage effectif (1 décimale).
    docRabaisTotal: (l, p, net) => { const b = money2(brut(l)); const r = money2(Math.max(0, b - net)); return { brutAbsolu:b, rabais:r, pct: b>0 ? Math.round(r/b*1000)/10 : 0 }; },
    libelleRemise,
    euro: n => (Math.round((+n||0)*100)/100).toFixed(2).replace('.', ',') + ' €', esc: s => String(s == null ? '' : s), fmtDate: d => d || '',
    orderNumber: o => '2026-' + String(o.id).padStart(3, '0'), today: () => '2026-11-27', FACT_STYLE: '', FACT_LOGO: '', factRibAvisCol: () => '',
    closeModal: () => {}, _docSel: new Set(), docUpdateSelBar: () => {}, _prepDocPdfMail: () => {}, _docMailBtns: () => '',
    openPrintView: html => { out.html = html; }, history: { state: null }, window: { addEventListener(){}, removeEventListener(){} },
  };
  const noms = Object.keys(deps);
  await new Function(...noms, src + '\nreturn devisGroupeGenerate();')(...noms.map(k => deps[k]));
  return out.html || '';
}
const vert = h => [...h.matchAll(/<tr class="tc-remise"><td>([^<]*)<\/td><td class="mt">([^<]*)</g)].map(m => [m[1], m[2]]);

(async () => {
  const dv = (id, n, b, rem, extra) => Object.assign({ id, type:'devis', numero:n, date:'2026-11-27', montant:b-rem, remiseGlobaleEur:rem, lignes:[{ libelle:n, montantHT:b }] }, extra || {});
  const devis = [dv(1, 'DEV-A', 200, 20), dv(2, 'DEV-B', 100, 0), dv(3, 'DEV-C', 150, 15, { remiseTarifPro:true })];
  const cmd = [{ id:7, date:'2026-11-20', montant:90, remiseGlobaleEur:10, lignes:[{ libelle:'X', montantHT:100 }] }];
  const h = await generer(devis, cmd);
  const lignes = vert(h);

  // ── A. Sections ──
  check('A. section devis avec remise : « Total devis sans réduction » + ligne verte', /<tr class="tc-brut"><td>Total devis sans réduction<\/td><td class="mt">200,00 €/.test(h) && lignes.some(([l, m]) => l === 'Total des remises (−10%)' && m === '−20,00 €'));
  check('A. section devis sans remise : aucune ligne de réduction', !/Total devis sans réduction<\/td><td class="mt">100,00 €/.test(h));
  check('A. remise saisie « Tarif pro » : libellée « Remise tarif pro »', lignes.some(([l, m]) => l === 'Remise tarif pro (−10%)' && m === '−15,00 €'));
  check('A. section commande : ligne verte conservée', lignes.some(([l, m]) => l === 'Total des remises (−10%)' && m === '−10,00 €'));
  check('A. 3 lignes vertes au total (DEV-A, DEV-C, commande)', lignes.length === 3);

  // ── B. Pied du document ──
  check('B. « Total avant réductions » = somme des bruts (550 €)', /Total avant réductions<\/span><span>550,00 €/.test(h));
  check('B. « Total des remises » en vert = somme (45 €), part tarif pro signalée, % en virgule', /<div class="lg reduc"><span>Total des remises \(dont remise tarif pro\) \(−8,2%\)<\/span><span>−45,00 €/.test(h));
  check('B. total groupé inchangé (505 €)', /Total groupé \(indicatif\)<\/span><span>505,00 €/.test(h));
  const sans = await generer([dv(2, 'DEV-B', 100, 0)], []);
  check('B. aucune remise nulle part : aucun récapitulatif de réduction', !/Total avant réductions/.test(sans) && !/tc-remise/.test(sans));

  // ── C. Corrections au passage ──
  check('C. devis seul : « Rabais total consenti » (plus « totalAffiche » imprimé chez le client)', /Rabais total consenti/.test(APP) && !/Rabais totalAffiche/.test(APP));
  check('C. pourcentages des récapitulatifs en virgule (facture comprise)', !/\$\{p>0\?` \(−\$\{p\}%\)`/.test(APP) && !/\$\{R\.pct>0\?` \(−\$\{R\.pct\}%\)`/.test(APP));
  check('C. bloc des totaux insécable (jamais le total seul en haut de page)', /\.grand \{ margin-top:4mm; width:100%; break-inside:avoid; page-break-inside:avoid; \}/.test(APP));
  check('C. facture : récapitulatif vert intact', /Total commande sans réduction<\/td>/.test(fn('async function genererFactureMultiple(')) && /class="lg reduc"/.test(fn('async function genererFactureMultiple(')));

  // ── D. Livraison ──
  check('D. APP_VERSION >= v1542', (m => !!m && +m[1] >= 1542)(APP.match(/const APP_VERSION = 'v(\d+)';/)));
  const SW = require('fs').readFileSync(require('path').join(__dirname, '..', 'service-worker.js'), 'utf8');
  check('D. cache du service worker incrémenté (>= v572)', (m => !!m && +m[1] >= 572)(SW.match(/const CACHE = 'sm-iphone-v(\d+)'/)));

  console.log(`v1542 — ${pass} assertions OK, ${fail} en échec`);
  if(fail){ failures.forEach(x => console.log('  ✗ ' + x)); process.exit(1); }
})();
