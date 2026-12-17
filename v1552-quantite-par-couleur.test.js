'use strict';
// v1552 — QUANTITÉ PAR COULEUR DANS LA PERSONNALISATION.
// Ben (suite de v1551, où le récap ne pouvait pas répartir les macarons par couleur) : « Oui je veux une quantité
// par couleur si possible ».
//
// Saisie : champ « Qté » en tête de chaque ligne couleur → parfum (facultatif), stocké dans persoCouleurs[i].qte.
// Le total « Nombre de macarons personnalisés » (celui qui est facturé) SUIT la somme tant qu'il est vide ou égal
// à elle ; tapé à une autre valeur, il n'est jamais écrasé : un bandeau montre l'écart et propose « Mettre le
// total à N ». Lu partout : fiche commande, encadré du devis/de la facture, récap par période (v1551).
//
// Vérifié aussi dans Chrome sans tête, vraie app, iPhone 390 px : commande à 2 couleurs sans quantité → 30 et 18
// saisis → total 48 automatiquement, « ✓ 48 macarons répartis » ; total tapé à 60 puis 20 au lieu de 18 → total
// reste 60, « ⚠ Réparti : 50 / 60 — il en reste 10 à répartir » ; « Mettre le total à 50 » → 50 ; enregistrement
// réel (saveCmd) → persoMacarons 50, qte 30 et 20 relues ; encadré document « 30 × Rose pâle → Framboise » ;
// récap période « Rose pâle 30 mac. · Bleu 20 mac. » ; aucune erreur JS.
const { APP } = require('./_extract');
const fs = require('fs'), path = require('path');
let pass = 0, fail = 0; const failures = [];
function check(l, c){ if(c){ pass++; } else { fail++; failures.push(l); } }
const fn = nom => { const i = APP.search(new RegExp('(async )?function ' + nom + '\\(')); if(i < 0) return ''; const j = APP.indexOf('\n}\n', i); return APP.slice(i, j + 3); };
const esc = x => String(x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const SRC = ['normTxt','_orderRefDate','cmdPersonnalisation','persoCoulSomme','persoTotalSuitSomme','persoCoulSommeHtml',
  'cmdPersoCoulRows','cmdPersoCoulRowHtml','factPersoBox','periodePersoRecap','periodePersoHtml'].map(fn);
check('0. fonctions retrouvées', SRC.every(s => s.length > 30));
const M = new Function('esc', 'const qty = x => String(x); const fmtDate = d => d; const persoPastille = c => "•";\n' + SRC.join('\n')
  + '\nreturn { persoCoulSomme, persoTotalSuitSomme, persoCoulSommeHtml, cmdPersoCoulRows, cmdPersoCoulRowHtml, factPersoBox, periodePersoRecap, periodePersoHtml };')(esc);

// ── A. Somme et règle du total ──
const L = [{ couleur:'Rose', parfum:'Framboise', qte:30 }, { couleur:'Bleu', parfum:'Vanille', qte:'18' }, { couleur:'Or', parfum:'' }];
check('A. somme des quantités (texte accepté, ligne sans quantité = 0)', M.persoCoulSomme(L) === 48);
check('A. somme robuste : liste absente, quantité négative ou décimale', M.persoCoulSomme(null) === 0 && M.persoCoulSomme([{ qte:-4 }, { qte:2.6 }]) === 3);
check('A. total vide → il suit la somme', M.persoTotalSuitSomme('', L) && M.persoTotalSuitSomme(0, L));
check('A. total égal à la somme → il continue de la suivre', M.persoTotalSuitSomme(48, L));
check('A. total tapé à une autre valeur → jamais écrasé', !M.persoTotalSuitSomme(60, L));

// ── B. Bandeau de répartition ──
check('B. aucune quantité saisie → pas de bandeau (comme avant)', M.persoCoulSommeHtml([{ couleur:'Or' }], 24) === '');
check('B. réparti pile', /✓ 48 macarons répartis/.test(M.persoCoulSommeHtml(L, 48)));
const manque = M.persoCoulSommeHtml(L, 60);
check('B. il en manque : écart + bouton pour caler le total', /Réparti : 48 \/ 60 — il en reste 12 à répartir/.test(manque) && /onclick="cmdPersoTotalDepuisCouleurs\(\)">Mettre le total à 48</.test(manque));
check('B. trop : écart signalé', /12 de plus que le total/.test(M.persoCoulSommeHtml(L, 36)));
check('B. total non renseigné', /48 \/ \? — total non renseigné/.test(M.persoCoulSommeHtml(L, 0)));

// ── C. Ligne de saisie ──
const row = M.cmdPersoCoulRowHtml('Rose', 'Framboise', 30);
check('C. champ « Qté » en tête, pré-rempli, recalcul à la frappe', /class="pc-qte"[^>]*value="30"[^>]*oninput="cmdPersoCoulMaj\(\)"/.test(row) && row.indexOf('pc-qte') < row.indexOf('pc-coul'));
check('C. sans quantité : champ vide (pas « 0 »)', /class="pc-qte"[^>]*value=""/.test(M.cmdPersoCoulRowHtml('Or', '', undefined)));
check('C. supprimer une ligne remet le total et le bandeau à jour', /\.remove\(\);cmdPersoCoulMaj\(\)/.test(row));
check('C. relecture : la quantité enregistrée revient dans le champ', /value="18"/.test(M.cmdPersoCoulRows(L)));
const col = fn('cmdPersoCoulCollect');
check('C. collecte : qte enregistrée seulement si > 0 (ancien format inchangé sinon)', /const q=Math\.max\(0, Math\.round\(\+\(row\.querySelector\('\.pc-qte'\)\?\.value\)\|\|0\)\)/.test(col) && /if\(q>0\) e\.qte=q;/.test(col));
const maj = fn('cmdPersoCoulMaj');
check('C. le total suit la somme seulement s\'il n\'a pas été tapé à la main', /nb\.dataset\.auto!=='0' && s>0/.test(maj));
check('C. taper le total le fige ; le vider le refait suivre', /oninput="this\.dataset\.auto=\(this\.value===''\?'1':'0'\);cmdRecalc\(\);cmdPersoCoulMaj\(\)"/.test(APP));
check('C. à l\'ouverture, l\'état « suit » vient de la commande', /data-auto="\$\{persoTotalSuitSomme\(o\.persoMacarons, o\.persoCouleurs\)\?'1':'0'\}"/.test(APP));

// ── D. Devis / facture ──
const box = M.factPersoBox(48, L);
check('D. encadré du document : « 30 × » devant la couleur', /<span class="perso-qte"[^>]*>30 ×<\/span>•<span class="perso-coul">Rose<\/span>/.test(box));
check('D. ligne sans quantité : rien d\'ajouté (documents d\'avant inchangés)', !/perso-qte/.test(M.factPersoBox(10, [{ couleur:'Or', parfum:'Vanille' }])));

// ── E. Fiche commande ──
const enc = fn('cmdEncartPersoHtml');
check('E. fiche : quantité devant la couleur', /\(\+c\.qte\|\|0\)>0\?`<b[^`]*>\$\{Math\.round\(\+c\.qte\)\} ×<\/b>`:''/.test(enc));
check('E. fiche : écart de répartition signalé', /const _sRep = persoCoulSomme\(coul\);/.test(enc) && /Réparti par couleur : \$\{_sRep\}/.test(enc));

// ── F. Récap par période ──
const O = [
  { id:1, dateEvenement:'2026-12-18', perso:true, persoMacarons:48, persoCouleurs:[{ couleur:'Rose', parfum:'Framboise', qte:30 }, { couleur:'Bleu', parfum:'Vanille', qte:18 }] },
  { id:2, dateEvenement:'2026-12-20', perso:true, persoMacarons:40, persoCouleurs:[{ couleur:'rose', parfum:'Litchi', qte:40 }] },
  { id:3, dateEvenement:'2026-12-21', perso:true, persoMacarons:12, persoCouleurs:[{ couleur:'Bleu', parfum:'Myrtille' }] },
];
const R = M.periodePersoRecap(O);
const rose = R.couleurs.parCouleur.find(e => e.couleur.toLowerCase() === 'rose'), bleu = R.couleurs.parCouleur.find(e => e.couleur === 'Bleu');
check('F. macarons par couleur additionnés sur la période', rose.nbMac === 70 && rose.nbCmd === 2 && rose.nbCmdSansQte === 0);
check('F. commande sans quantité pour la couleur : comptée à part, jamais devinée', bleu.nbMac === 18 && bleu.nbCmd === 2 && bleu.nbCmdSansQte === 1);
check('F. la couleur la plus produite d\'abord', R.couleurs.parCouleur[0] === rose);
const H = M.periodePersoHtml(R, {});
check('F. affichage : macarons par couleur + « dont N sans qté »', /70 mac\./.test(H) && /2 cmd · dont 1 sans qté/.test(H) && /n'a pas été saisie/.test(H));
check('F. détail par commande : « 30 Rose → Framboise »', /30 Rose → Framboise, 18 Bleu → Vanille/.test(H));
check('F. une seule commande : « Voir la commande personnalisée »', /Voir la commande personnalisée/.test(M.periodePersoHtml(M.periodePersoRecap([O[0]]), {})));

// ── G. Version ──
const SW = fs.readFileSync(path.join(__dirname, '..', 'service-worker.js'), 'utf8');
check('G. APP_VERSION >= v1552', (m => !!m && +m[1] >= 1552)(APP.match(/const APP_VERSION = 'v(\d+)';/)));
check('G. cache du service worker incrémenté (>= v582)', (m => !!m && +m[1] >= 582)(SW.match(/const CACHE = 'sm-iphone-v(\d+)'/)));

failures.forEach(f => console.log('  ✗ ' + f));
console.log(`v1552 — ${pass} assertions OK, ${fail} en échec`);
if(fail) process.exit(1);
