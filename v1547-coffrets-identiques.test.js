'use strict';
// v1547 — MODIFIER UN COFFRET ET SES COPIES IDENTIQUES EN UNE FOIS.
// Ben : « Lors d'un changement d'un coffret, poser la question « appliquer à tous les coffrets identiques ».
// Si oui, le changement se fait aussitôt sur l'ensemble. Si non, un sélecteur permet de choisir à combien
// de coffrets appliquer ce changement. Par défaut 1, modifiable. »
//
// Vérifié aussi dans Chromium sans tête, formulaire réel : coffret de 4 (Citron ×2, Chocolat au lait ×2) à
// 9 €, dupliqué ×6 → aucun bandeau ; la 3e copie passe à Chocolat noir → bandeau « 5 autres coffrets
// identiques… Oui, à tous (6) / Non, choisir combien » sous le compteur ; « Non » → sélecteur 1…6, défaut
// 1 ; « 3 » → cette copie et les 2 suivantes changent, elles restent repliées, les autres non ; le 1er
// coffret passe à 10 € → bandeau « 2 autres » (ceux restés identiques) → « Oui » → 3 coffrets à 10 € ;
// lignes stockées indépendantes, aucune donnée d'affichage enregistrée ; aucune erreur JS.
const { APP } = require('./_extract');
const fs = require('fs'), path = require('path');
let pass = 0, fail = 0; const failures = [];
function check(l, c){ if(c){ pass++; } else { fail++; failures.push(l); } }
const fn = nom => { const i = APP.search(new RegExp('(async )?function ' + nom + '\\(')); if(i < 0) return ''; const j = APP.indexOf('\n}\n', i); return APP.slice(i, j + 3); };

const SIG_IGNORE = (APP.match(/const COFFRET_SIG_IGNORE = \[[^\]]*\];/)||[''])[0];
const M = new Function(SIG_IGNORE + "\n" + fn('coffretSignature') + fn('coffretJumeaux') + fn('coffretAppliquerAuxJumeaux')
  + '\nreturn { coffretSignature, coffretJumeaux, coffretAppliquerAuxJumeaux };')();
const cof = (parfums, extra) => Object.assign({ type:'coffret', taille:4, parfums, prixUnitaireApplique:9, prixLibre:true, embMode:'standard', embMatId:null, remisePct:0 }, extra||{});
const clone = x => JSON.parse(JSON.stringify(x));

// ── A. Empreinte ──
const sig = M.coffretSignature;
check('A. replié / ouvert : même coffret', sig(cof({ A:2, B:2 })) === sig(cof({ A:2, B:2 }, { repli:true })));
check('A. ordre des parfums et parfums à 0 sans effet', sig(cof({ A:2, B:2 })) === sig(cof({ B:2, A:2, C:0 })));
check('A. parfum, quantité, prix, taille, emballage, remise, sans parfum : tout compte',
  [cof({ A:2, C:2 }), cof({ A:3, B:1 }), cof({ A:2, B:2 }, { prixUnitaireApplique:10 }), cof({ A:2, B:2 }, { taille:6 }),
   cof({ A:2, B:2 }, { embMode:'autre', embMatId:3 }), cof({ A:2, B:2 }, { remisePct:10 }), cof({ A:2 }, { sansParfum:2 })]
   .every(c => sig(c) !== sig(cof({ A:2, B:2 }))));
check('A. sansParfum à 0 = absent', sig(cof({ A:4 }, { sansParfum:0 })) === sig(cof({ A:4 })));
check('A. seuls les coffrets ont une empreinte', sig({ type:'vrac', parfums:{} }) === '' && sig(null) === '');

// ── B. Jumeaux ──
const L = [cof({ A:2, B:2 }), cof({ A:2, B:2 }, { repli:true }), { type:'prestation', libelle:'Livraison' }, cof({ A:2, B:2 }, { repli:true }), cof({ A:4 }), cof({ A:2, B:2 })];
check('B. identiques à la photo, sauf soi-même et sauf les autres types', M.coffretJumeaux(L, 3, L[3]).join() === '5,1,0');
check('B. ordre : ceux qui suivent d\'abord, puis les plus proches avant', M.coffretJumeaux(L, 1, L[1]).join() === '3,5,0');
check('B. un coffret vide n\'a pas de jumeaux à suivre', M.coffretJumeaux([cof({}), cof({})], 0, cof({})).length === 0);
check('B. coffret différent de tous : aucun', M.coffretJumeaux(L, 4, L[4]).length === 0);

// ── C. Application ──
let l2 = clone(L); l2[1].parfums = { A:2, C:2 }; delete l2[1].repli;
const j = M.coffretJumeaux(l2, 1, L[1]);   // photo d'avant la modification
let n = M.coffretAppliquerAuxJumeaux(l2, 1, j, 3);
check('C. « 3 » : ce coffret + 2 jumeaux (les plus proches)', n === 2 && sig(l2[3]) === sig(l2[1]) && sig(l2[5]) === sig(l2[1]) && sig(l2[0]) === sig(L[0]));
check('C. chaque copie garde son état replié', l2[3].repli === true && !('repli' in l2[5]));
check('C. copies indépendantes (pas le même objet)', l2[3] !== l2[1] && l2[3].parfums !== l2[1].parfums);
let l3 = clone(L); l3[0].prixUnitaireApplique = 10;
n = M.coffretAppliquerAuxJumeaux(l3, 0, M.coffretJumeaux(l3, 0, L[0]), 4);
check('C. « Oui, à tous » : tous les jumeaux', n === 3 && [1,3,5].every(k => l3[k].prixUnitaireApplique === 10) && l3[4].prixUnitaireApplique === 9 && l3[2].type === 'prestation');
let l4 = clone(L); l4[0].prixUnitaireApplique = 11;
check('C. « 1 » (défaut) : ce coffret seulement', M.coffretAppliquerAuxJumeaux(l4, 0, M.coffretJumeaux(l4, 0, L[0]), 1) === 0 && [1,3,5].every(k => l4[k].prixUnitaireApplique === 9));
check('C. nombre au-delà du possible : borné, jamais d\'erreur', M.coffretAppliquerAuxJumeaux(clone(L), 0, [1,3], 99) === 2 && M.coffretAppliquerAuxJumeaux(clone(L), 0, [1], 'x') === 0);

// ── D. Interface ──
const dc = fn('drawCoffretLine');
check('D. photo « avant » hors de la ligne (WeakMap), suivie tant que le coffret a des jumeaux',
  /const _coffretAvant = new WeakMap\(\)/.test(APP) && /if\(!_coffretAvant\.has\(ln\) \|\| coffretJumeaux\(cmdLines, i, ln\)\.length\) _coffretAvant\.set\(ln,/.test(dc));
check('D. bandeau affiché sous le compteur de remplissage', dc.indexOf('${coffretBandeauJumeaux(ln,i)}') > dc.indexOf('rempliTxt}${totQ===cap'));
const bd = fn('coffretBandeauJumeaux');
check('D. bandeau seulement si modifié ET avec jumeaux', /coffretSignature\(ln\)===coffretSignature\(avant\)\) return ''/.test(bd) && /if\(!jum\.length\) return ''/.test(bd));
check('D. « Oui, à tous (N) » et « Non, choisir combien »', /Oui, à tous \(\$\{total\}\)/.test(bd) && /Non, choisir combien/.test(bd));
check('D. sélecteur 1…N, 1 sélectionné par défaut', /for\(let n=1;n<=total;n\+\+\)/.test(bd) && /\$\{n===1\?' selected':''\}/.test(bd) && /ce coffret seulement/.test(bd));
const va = fn('coffretValiderJumeaux');
check('D. après réponse : nouvelles photos (bandeau fermé), redessin', /_coffretAvant\.set\(ln,/.test(va) && /_coffretChoixNb\.delete\(ln\)/.test(va) && /drawLines\(\)/.test(va));
check('D. rien n\'est enregistré dans la commande : cmdLinesToStored ne connaît pas la photo', !/_coffretAvant|_coffretChoixNb/.test(fn('cmdLinesToStored')));

// ── E. Version ──
const SW = fs.readFileSync(path.join(__dirname, '..', 'service-worker.js'), 'utf8');
check('E. APP_VERSION >= v1547', (m => !!m && +m[1] >= 1547)(APP.match(/const APP_VERSION = 'v(\d+)';/)));
check('E. cache du service worker incrémenté (>= v577)', (m => !!m && +m[1] >= 577)(SW.match(/const CACHE = 'sm-iphone-v(\d+)'/)));

failures.forEach(f => console.log('  ✗ ' + f));
console.log(`v1547 — ${pass} assertions OK, ${fail} en échec`);
if(fail) process.exit(1);
