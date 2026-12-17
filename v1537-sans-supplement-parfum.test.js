'use strict';
// v1537 — PLUS DE SUPPLÉMENT « +3 € PAR PARFUM SUPPLÉMENTAIRE ».
// Ben : « Je veux que tu enlèves la règle du +3 € par parfum supplémentaire partout où il apparaît. »
//
// CE QUI CHANGE : toute ligne coffret saisie ou enregistrée à partir de v1537 → 0 € de supplément, quel
// que soit le nombre de parfums (saisie, fiche commande, devis, factures, analyses : tous lisent le même
// helper coffretSupplementParfums). Textes « +3 € » et « jusqu'à N parfums inclus » retirés.
//
// CE QUI NE BOUGE PAS (même règle que les gros macarons à 6,50 € du 08/11 : « les commandes et devis déjà
// enregistrés gardent leurs prix, même rouverts ») : le total d'une ligne ENREGISTRÉE est recalculé à
// chaque lecture — retirer la règle sans garde aurait fait baisser en silence des commandes, devis et
// factures déjà émis. Une ligne d'avant v1537 garde son calcul, y compris rouverte puis réenregistrée.
const { stripComments, APP } = require('./_extract');
let pass = 0, fail = 0; const failures = [];
function check(l, c){ if(c){ pass++; } else { fail++; failures.push(l); } }
const fn = m => { const i = APP.indexOf(m); if(i < 0) return ''; const j = APP.indexOf('\n}\n', i); return APP.slice(i, j + 3); };
const money2 = x => Math.round((+x + Number.EPSILON) * 100) / 100;
const LIM = { 6: 3, 8: 4, 10: 4, 16: 4, 25: 5 };
const supp = new Function('BOX_FLAVOR_LIMIT', 'FLAVOR_SURCHARGE', 'money2', fn('function coffretSupplementParfums(') + '\nreturn coffretSupplementParfums;')(LIM, 3, money2);

// ── A. Nouvelles lignes : plus aucun supplément ──
check('A. ligne enregistrée depuis v1537 : coffret 6, 6 parfums → 0 €', supp({ taille: 6, sansSupplParfum: true }, 6) === 0);
check('A. ligne enregistrée depuis v1537 : coffret 25, 10 parfums → 0 €', supp({ taille: 25, sansSupplParfum: true }, 10) === 0);
check('A. ligne EN SAISIE (nouvelle, quel que soit son chemin de création) : coffret 6, 5 parfums → 0 €', supp({ taille: 6, parfums: {} }, 5, { edition: true }) === 0);
check('A. ligne en saisie, format libre : toujours 0 €', supp({ taille: 4, prixLibre: true }, 4, { edition: true }) === 0);

// ── B. Historique : intact, au centime ──
check('B. ligne enregistrée AVANT v1537 (sans marqueur) : coffret 6, 5 parfums → +6 € comme avant', supp({ taille: 6 }, 5) === 6);
check('B. … coffret 25, 7 parfums → +6 €', supp({ taille: 25 }, 7) === 6);
check('B. … format hors standard historique : calcul d\'origine (12 mac., 5 parfums → +15 €)', supp({ taille: 12 }, 5) === 15);
check('B. ligne d\'avant v1537 ROUVERTE en saisie : garde son supplément', supp({ taille: 6, supplParfumHerite: true }, 5, { edition: true }) === 6);
check('B. format libre v1509 inchangé (0 € même sans marqueur)', supp({ taille: 4, prixLibre: true }, 4) === 0);

// ── C. Aller-retour saisie ↔ enregistrement (le marqueur survit, l'historique aussi) ──
const toEdit = fn('function _lineToEdit(');
const toStored = fn('function cmdLinesToStored(');
check('C. _lineToEdit : une ligne sans marqueur (d\'avant v1537) est rouverte « héritée »', /supplParfumHerite:\(ln\.sansSupplParfum!==true\)\|\|undefined/.test(toEdit));
check('C. cmdLinesToStored : toute ligne non héritée est enregistrée « sansSupplParfum »', /sansSupplParfum: \(ln\.supplParfumHerite===true\) \? undefined : true/.test(toStored));
// Simulation de l'aller-retour avec les deux règles exactes.
const rouvrir = ln => ({ ...ln, supplParfumHerite: (ln.sansSupplParfum !== true) || undefined });
const enregistrer = ln => ({ ...ln, sansSupplParfum: (ln.supplParfumHerite === true) ? undefined : true });
const ancienne = { taille: 6 };
const apres = enregistrer(rouvrir(ancienne));
check('C. ancienne ligne rouverte puis réenregistrée : supplément conservé (+6 € pour 5 parfums)', supp(apres, 5) === 6 && supp(rouvrir(ancienne), 5, { edition: true }) === 6);
const nouvelle = enregistrer({ taille: 6 });
check('C. nouvelle ligne enregistrée puis rouverte puis réenregistrée : toujours 0 €', supp(nouvelle, 5) === 0 && supp(rouvrir(nouvelle), 5, { edition: true }) === 0 && supp(enregistrer(rouvrir(nouvelle)), 5) === 0);

// ── D. Tous les points de calcul passent par le helper, avec le bon contexte ──
const base = fn('function lineTotalBase(');
check('D. saisie (lineTotalBase) : contexte édition', /coffretSupplementParfums\(ln, nbDiff, \{edition:true\}\)/.test(base));
check('D. enregistré (lineTotalStored) : contexte enregistré (marqueur de la ligne)', /coffretSupplementParfums\(ln, nbDiff\) :/.test(fn('function lineTotalStored(')));
check('D. éditeur de ligne coffret : contexte édition', /coffretSupplementParfums\(ln,nbDiff,\{edition:true\}\)/.test(fn('function drawCoffretLine(')));
const src = stripComments(APP);
const mult = src.match(/\*\s*FLAVOR_SURCHARGE/g) || [];
const affich = src.match(/over\?`[^`]*\$\{euro\(over\*FLAVOR_SURCHARGE\)\}/g) || [];
check('D. « × 3 € » : 5 occurrences seulement — le helper, 2 replis de test, 2 affichages conditionnés par le helper (over)', mult.length === 5 && affich.length === 2);
check('D. lignes de calcul internes (prévision marché, rentabilité d\'une composition) : sans supplément', /lignes: \[\{ type:'coffret', taille:6, parfums, sansSupplParfum:true \}\]/.test(APP) && /const lnDraft = \{ type:'coffret', taille:\+taille\|\|0, parfums, sansSupplParfum:true \};/.test(APP));

// ── E. Textes ──
const dcl = fn('function drawCoffretLine(');
check('E. éditeur : « prix final — sans supplément parfum » pour toute nouvelle ligne', /\(_formatLibre \|\| !_supplHerite\) \? 'prix final — sans supplément parfum'/.test(dcl));
const comp = fn('function _renderCompositionsModale(');
check('E. assistant de composition : « sans supplément », « +3 € » seulement pour une ligne héritée', /Tu peux en ajouter, <b>sans supplément<\/b>/.test(comp) && /\(extra>0 && _herite\)/.test(comp));

// ── F. Livraison ──
check('F. APP_VERSION >= v1537', (m => !!m && +m[1] >= 1537)(APP.match(/const APP_VERSION = 'v(\d+)';/)));
const SW = require('fs').readFileSync(require('path').join(__dirname, '..', 'service-worker.js'), 'utf8');
check('F. cache du service worker incrémenté (>= v567)', (m => !!m && +m[1] >= 567)(SW.match(/const CACHE = 'sm-iphone-v(\d+)'/)));

console.log(`v1537 — ${pass} assertions OK, ${fail} en échec`);
if(fail){ failures.forEach(x => console.log('  ✗ ' + x)); process.exit(1); }
