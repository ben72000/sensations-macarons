'use strict';
// v1548 — MODIFIER UNE ENTRÉE DE STOCK DE MATIÈRE PREMIÈRE (lot).
// Ben : « pouvoir éditer une entrée de stock de matière première. Aujourd'hui il n'est pas possible de
// modifier une quantité. Il faut supprimer et recommencer en cas d'erreur de saisie. »
//
// Vérifié aussi dans Chromium sans tête, app complète :
//  • lot de poudre d'amande 500 g / 5 €, 200 g déjà consommés → formulaire pré-rempli (500 g, 5 €, AM-1,
//    DLC), « Déjà utilisé sur ce lot 200 g », matière verrouillée ; corrigé à 1000 g / 9 € → reçu 1 kg,
//    restant 0,8 kg, 9 €/kg ;
//  • corrigé à 100 g → refus « 200 g de ce lot sont déjà utilisés », lot inchangé ;
//  • lot jamais utilisé saisi 2 kg sur la mauvaise matière → corrigé en 0,2 kg de sucre glace, n° SG-7 →
//    stocks : amande 0,8 kg, sucre 0,2 kg ; aucune erreur JS.
const { APP } = require('./_extract');
const fs = require('fs'), path = require('path');
let pass = 0, fail = 0; const failures = [];
function check(l, c){ if(c){ pass++; } else { fail++; failures.push(l); } }
const fn = nom => { const i = APP.search(new RegExp('(async )?function ' + nom + '\\(')); if(i < 0) return ''; const j = APP.indexOf('\n}\n', i); return APP.slice(i, j + 3); };
const round3 = x => Math.round((+x || 0) * 1000) / 1000;
const M = new Function('round3', fn('lotQteUtilisee') + fn('lotCorrigerQuantite') + fn('lotQteVersNative')
  + '\nreturn { lotQteUtilisee, lotCorrigerQuantite, lotQteVersNative };')(round3);

// ── A. Quantité ──
const lot = { qteInitiale:0.5, qteRestante:0.3 };
check('A. déjà utilisé = reçu − restant', M.lotQteUtilisee(lot) === 0.2);
check('A. jamais négatif', M.lotQteUtilisee({ qteInitiale:1, qteRestante:1.2 }) === 0 && M.lotQteUtilisee(null) === 0);
let r = M.lotCorrigerQuantite(lot, 1);
check('A. hausse : le restant monte d\'autant (1 − 0,2 = 0,8)', r.ok && r.qteRestante === 0.8);
r = M.lotCorrigerQuantite(lot, 0.25);
check('A. baisse : le restant baisse d\'autant (0,25 − 0,2 = 0,05)', r.ok && r.qteRestante === 0.05);
check('A. baisse jusqu\'au déjà utilisé : restant 0', M.lotCorrigerQuantite(lot, 0.2).qteRestante === 0);
r = M.lotCorrigerQuantite(lot, 0.1);
check('A. sous le déjà utilisé : refus', !r.ok && r.erreur === 'utilise' && r.utilise === 0.2);
check('A. quantité nulle ou invalide : refus', !M.lotCorrigerQuantite(lot, 0).ok && !M.lotCorrigerQuantite(lot, 'x').ok);
check('A. lot neuf : restant = nouvelle quantité', M.lotCorrigerQuantite({ qteInitiale:2, qteRestante:2 }, 0.2).qteRestante === 0.2);
check('A. arrondis au gramme (pas de 0,30000000000000004)', M.lotCorrigerQuantite({ qteInitiale:0.3, qteRestante:0.1 }, 0.5).qteRestante === 0.3);

// ── B. Unités ──
check('B. 500 g pour une matière en kg → 0,5', M.lotQteVersNative(500, 'g', 'kg', false) === 0.5);
check('B. 2 kg pour une matière en g → 2000', M.lotQteVersNative(2, 'kg', 'g', false) === 2000);
check('B. même unité → inchangé', M.lotQteVersNative(0.2, 'kg', 'kg', false) === 0.2);
check('B. emballage : jamais converti', M.lotQteVersNative(50, 'g', 'kg', true) === 50);
check('B. même règle que la réception (saveLot)', /_uniteSaisie==='g'  && _uniteNative==='kg'\) _facteur = 1\/1000/.test(fn('saveLot')));

// ── C. Enregistrement ──
const sv = fn('lotEditSave');
check('C. relu en base avant d\'écrire', /db\.materialLots\.get\(\+id\)/.test(sv));
check('C. matière verrouillée si le lot a servi (consommations actives)', /filter\(c=>!c\.annuleeInventaire\)/.test(sv) && /const matId = conso\.length \? l\.materialId :/.test(sv));
check('C. quantité contrôlée par lotCorrigerQuantite, message en g pour une denrée', /lotCorrigerQuantite\(l, qte\)/.test(sv) && /déjà utilisés : la quantité reçue ne peut pas être inférieure/.test(sv));
check('C. reçu + restant + prix unitaire réécrits ensemble', /qteInitiale: qte, qteRestante: calc\.qteRestante/.test(sv) && /prixUnitaire: qte>0 \? \(prix\/qte\) : 0/.test(sv));
check('C. tous les champs de la réception sont corrigeables', ['supplierId','lotFournisseur','dateReception','dlc','refProduit','commentaire'].every(k => new RegExp(k + ':').test(sv)));
check('C. emballage : DLC vide', /dlc: emb \? '' :/.test(sv));
check('C. date de réception obligatoire', /Date de réception obligatoire/.test(sv));
check('C. traces conservées (ajustInventaire, ouvertLe, inventaire non touchés)', !/ajustInventaire|ouvertLe|inventaire:/.test(sv));

// ── D. Formulaire et bouton ──
const f = fn('lotEditForm');
check('D. pré-rempli : quantité en g pour une denrée en kg, prix, n° de lot, dates', /round3\(\(\+x\|\|0\)\*1000\)/.test(f) && /value="\$\{versSaisie\(l\.qteInitiale\)\}"/.test(f) && /id="f_lotf" value="\$\{esc\(l\.lotFournisseur/.test(f) && /id="f_dlc" value=/.test(f));
check('D. « Déjà utilisé sur ce lot » affiché s\'il y en a', /utilise>0\?`<div class="sum-box"><span>Déjà utilisé sur ce lot/.test(f));
check('D. matière désactivée si consommée', /\$\{conso\.length\?'disabled':''\}/.test(f));
check('D. bouton « ✏️ Modif. » sur chaque ligne de lot', /onclick="lotEditForm\(\$\{l\.id\}\)"[^>]*>✏️ Modif\./.test(fn('_lotRow')));

// ── E. Version ──
const SW = fs.readFileSync(path.join(__dirname, '..', 'service-worker.js'), 'utf8');
check('E. APP_VERSION >= v1548', (m => !!m && +m[1] >= 1548)(APP.match(/const APP_VERSION = 'v(\d+)';/)));
check('E. cache du service worker incrémenté (>= v578)', (m => !!m && +m[1] >= 578)(SW.match(/const CACHE = 'sm-iphone-v(\d+)'/)));

failures.forEach(x => console.log('  ✗ ' + x));
console.log(`v1548 — ${pass} assertions OK, ${fail} en échec`);
if(fail) process.exit(1);
