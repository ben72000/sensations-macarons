'use strict';
// v1549 — PINCEAU 🖌️ SUR LE LISTING DES COMMANDES PERSONNALISÉES.
// Ben : « rajouter un petit logo représentant un pinceau sur le listing des commandes pour les commandes
// comportant une personnalisation ».
// Vérifié aussi dans Chromium sans tête : cartes de la semaine (Martin couleurs → 🖌️ « couleurs » ; Petit
// couleurs + forfait création → « couleurs + logo » ; Durand sans perso → rien) et lignes repliées
// (À venir, À encaisser : Bernard logo, Leroy logo livrée) ; ancien tag « perso » retiré ; aucune erreur JS.
const { APP } = require('./_extract');
const fs = require('fs'), path = require('path');
let pass = 0, fail = 0; const failures = [];
function check(l, c){ if(c){ pass++; } else { fail++; failures.push(l); } }
const fn = nom => { const i = APP.search(new RegExp('(async )?function ' + nom + '\\(')); if(i < 0) return ''; const j = APP.indexOf('\n}\n', i); return APP.slice(i, j + 3); };
const M = new Function(fn('cmdPersonnalisation') + fn('cmdPinceauHtml') + '\nreturn { cmdPersonnalisation, cmdPinceauHtml };')();
const P = M.cmdPersonnalisation;

check('A. sans personnalisation : rien', !P({}).oui && M.cmdPinceauHtml({}) === '' && M.cmdPinceauHtml(null) === '');
check('A. couleurs : case cochée, quantité, ou détail couleur → parfum', P({ perso:true }).couleurs && P({ persoMacarons:24 }).couleurs && P({ persoCouleurs:[{ couleur:'Rose' }] }).couleurs);
check('A. détail couleur vide ignoré', !P({ persoCouleurs:[{}, null, { couleur:'' }] }).oui);
check('A. logo : case cochée, macarons logo, ou forfait création', P({ logo:true }).logo && P({ persoLogoNb:50 }).logo && P({ forfaitCreationNb:1 }).logo);
check('A. quantités nulles ou négatives ignorées', !P({ persoMacarons:0, persoLogoNb:-3, forfaitCreationNb:0.2 }).oui);
check('A. infobulle : « couleurs », « logo », « couleurs + logo »',
  /Personnalisation : couleurs"/.test(M.cmdPinceauHtml({ persoMacarons:3 })) && /Personnalisation : logo"/.test(M.cmdPinceauHtml({ persoLogoNb:3 }))
  && /Personnalisation : couleurs \+ logo"/.test(M.cmdPinceauHtml({ perso:true, logo:true })));
check('A. pinceau 🖌️', /🖌️/.test(M.cmdPinceauHtml({ perso:true })) && /class="cmd-pinceau"/.test(M.cmdPinceauHtml({ perso:true })));
// Mêmes critères que l'encart de la fiche commande (v1543)
const enc = fn('cmdEncartPersoHtml');
check('A. mêmes critères que l\'encart de la fiche', /if\(nP>0 \|\| coul\.length \|\| o\.perso\)/.test(enc) && /if\(nL>0 \|\| nF>0 \|\| o\.logo\)/.test(enc));

check('B. carte complète : pinceau à côté du nom du client', /<b>\$\{clientNom\}<\/b>\$\{cmdPinceauHtml\(o\)\}/.test(fn('_cmdRow')));
check('B. ancien tag « perso » retiré (remplacé par le pinceau)', !/<span class="tag event">perso<\/span>/.test(fn('_cmdRow')));
check('B. ligne repliée (À venir, À encaisser, terminées) : pinceau aussi', /\$\{esc\(clientNom\)\}<\/span>\$\{cmdPinceauHtml\(o\)\}/.test(fn('_cmdRowMini')));

const SW = fs.readFileSync(path.join(__dirname, '..', 'service-worker.js'), 'utf8');
check('C. APP_VERSION >= v1549', (m => !!m && +m[1] >= 1549)(APP.match(/const APP_VERSION = 'v(\d+)';/)));
check('C. cache du service worker incrémenté (>= v579)', (m => !!m && +m[1] >= 579)(SW.match(/const CACHE = 'sm-iphone-v(\d+)'/)));

failures.forEach(x => console.log('  ✗ ' + x));
console.log(`v1549 — ${pass} assertions OK, ${fail} en échec`);
if(fail) process.exit(1);
