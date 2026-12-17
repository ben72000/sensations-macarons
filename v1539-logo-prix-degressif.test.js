'use strict';
// v1539 — PRIX DÉGRESSIF DES MACARONS LOGO : SUR DEMANDE, PAR UNE CASE.
// Ben : « Je veux pouvoir facturer 1 € le macaron même avec plusieurs centaines et cocher la case prix
// dégressif seulement si le client demande une ristourne. »
// Case décochée (défaut d'un nouveau document) → prix du premier palier quelle que soit la quantité.
// Case cochée → paliers (1 € ≤ 99, 0,80 € 100–300, 0,70 € au-delà). Le document l'écrit : « (tarif dégressif) ».
// HISTORIQUE : le montant logo est RECALCULÉ à chaque affichage → un document d'avant v1539 (sans le
// champ) reste dégressif, même rouvert : son prix ne bouge pas.
//
// Vérifié aussi dans Chromium sans tête, app complète : ancienne commande (case cochée, 200 × 0,80 €,
// facture inchangée) ; nouvelle (case décochée, 200 × 1,00 €) ; formulaire vierge décoché puis coché
// (200 → 160 €) ; enregistrement après avoir coché (logoDegressif true, total 260 € = 100 + 160) ;
// devis rouvert, aperçu devis 200 × 1,00 €, conversion devis → commande (choix conservé).
const { APP } = require('./_extract');
let pass = 0, fail = 0; const failures = [];
function check(l, c){ if(c){ pass++; } else { fail++; failures.push(l); } }
const fn = m => { const i = APP.indexOf(m); if(i < 0) return ''; const j = APP.indexOf('\n}\n', i); return APP.slice(i, j + 3); };
const money2 = x => Math.round((+x + Number.EPSILON) * 100) / 100;
const PALIERS = [ { jusqua:99, prix:1.00 }, { jusqua:300, prix:0.80 }, { jusqua:Infinity, prix:0.70 } ];
let caseFormulaire = null;   // null = case absente du DOM
const docStub = { getElementById: id => (id === 'f_logoDeg' && caseFormulaire !== null) ? { checked: caseFormulaire } : null };
const L = new Function('money2', '_grilleOption', 'document', 'euro',
  fn('function _logoDegressifActif(') + fn('function logoPrixUnitPour(') + fn('function logoMontantPour(') + fn('function logoPaliersTexte(') + fn('function factLogoLignes(')
  + '\nreturn { _logoDegressifActif, logoPrixUnitPour, logoMontantPour, logoPaliersTexte, factLogoLignes };')(
  money2, ctx => (ctx && ctx.sansLogo) ? { logoPaliers:null } : { logoPaliers: PALIERS, forfaitCreation: 40 }, docStub,
  n => (Math.round(n*100)/100).toFixed(2).replace('.', ',') + ' €');
// forfaitCreationPour est appelé par factLogoLignes uniquement si nbForfait > 0 : non utilisé ici.

// ── A. Calcul ──
check('A. case décochée : 200 macarons à 1,00 € (pas de palier)', L.logoPrixUnitPour(200, { logoDegressif:false }) === 1 && L.logoMontantPour(200, { logoDegressif:false }) === 200);
check('A. case décochée : 500 macarons → toujours 1,00 € (500 €)', L.logoMontantPour(500, { logoDegressif:false }) === 500);
check('A. case cochée : paliers — 99 → 1 €, 100 → 0,80 €, 300 → 0,80 €, 301 → 0,70 €', L.logoPrixUnitPour(99, { logoDegressif:true }) === 1 && L.logoPrixUnitPour(100, { logoDegressif:true }) === 0.8 && L.logoPrixUnitPour(300, { logoDegressif:true }) === 0.8 && L.logoPrixUnitPour(301, { logoDegressif:true }) === 0.7);
check('A. HISTORIQUE : document sans le champ (d\'avant v1539) → dégressif comme avant (200 → 160 €)', L.logoMontantPour(200, {}) === 160);
check('A. sous 100 macarons, la case ne change rien (1 € des deux côtés)', L.logoMontantPour(50, { logoDegressif:true }) === L.logoMontantPour(50, { logoDegressif:false }));
check('A. option inexistante sur une ancienne grille : 0 € dans les deux cas', L.logoPrixUnitPour(200, { sansLogo:true, logoDegressif:false }) === 0);
caseFormulaire = false;
check('A. formulaire (sans contexte) : suit la case — décochée → 1 €', L.logoPrixUnitPour(200) === 1);
caseFormulaire = true;
check('A. formulaire : case cochée → 0,80 €', L.logoPrixUnitPour(200) === 0.8);
caseFormulaire = null;
check('A. case absente du DOM : comportement d\'origine (dégressif)', L.logoPrixUnitPour(200) === 0.8);

// ── B. Document ──
check('B. facture/devis, dégressif appliqué : « (tarif dégressif) » écrit', /200 macarons × 0,80 € \(tarif dégressif\)/.test(L.factLogoLignes(200, 0, { logoDegressif:true })));
check('B. prix de base : pas de mention', /200 macarons × 1,00 €<\/span>/.test(L.factLogoLignes(200, 0, { logoDegressif:false })));
check('B. dégressif coché mais quantité sous le premier palier : pas de mention trompeuse', !/dégressif/.test(L.factLogoLignes(50, 0, { logoDegressif:true })));
check('B. paliers en clair pour la case', L.logoPaliersTexte() === "1,00 € jusqu'à 99, 0,80 € de 100 à 300, 0,70 € au-delà de 300");

// ── C. Saisie, stockage, aller-retours (leçon v1488 : écrit ET relu partout) ──
const form = fn('async function cmdForm(');
check('C. nouveau document : case décochée par défaut (logoDegressif:false)', (form.match(/perso:false,logoDegressif:false\}/g) || []).length === 2);
check('C. case cochée si le document n\'a pas refusé le dégressif (ancien → cochée, prix inchangé)', /id="f_logoDeg" \$\{o\.logoDegressif!==false\?'checked':''\} onchange="cmdRecalc\(\)"/.test(APP));
check('C. devis rouvert : choix relu', /logoDegressif:dv\.logoDegressif,/.test(form));
const save = fn('async function saveCmd(');
check('C. enregistrement : booléen toujours explicite', /logoDegressif: !!\(document\.getElementById\('f_logoDeg'\)\?\.checked\)/.test(save));
check('C. devis enregistré : choix écrit', /logoDegressif: o\.logoDegressif,   \/\/ \[v1539\] absent/.test(save));
check('C. devis → commande : le prix signé est conservé', /logoDegressif: d\.logoDegressif,/.test(fn('async function docConvertToOrder(')));
check('C. commande → devis : choix conservé', (APP.match(/logoDegressif: o\.logoDegressif,   \/\/ \[v1539\]\n/g) || []).length === 1);
check('C. libellé : « prix de base, dégressif sur demande »', /Macarons avec logo <span style="color:#9a8a82;font-weight:400">— prix de base, dégressif sur demande<\/span>/.test(APP));

// ── D. Livraison ──
check('D. APP_VERSION >= v1539', (m => !!m && +m[1] >= 1539)(APP.match(/const APP_VERSION = 'v(\d+)';/)));
const SW = require('fs').readFileSync(require('path').join(__dirname, '..', 'service-worker.js'), 'utf8');
check('D. cache du service worker incrémenté (>= v569)', (m => !!m && +m[1] >= 569)(SW.match(/const CACHE = 'sm-iphone-v(\d+)'/)));

console.log(`v1539 — ${pass} assertions OK, ${fail} en échec`);
if(fail){ failures.forEach(x => console.log('  ✗ ' + x)); process.exit(1); }
