'use strict';
// v1551 — MACARONS PERSONNALISÉS DANS LE RÉCAP « TOTAL MACARONS PAR PARFUM SUR UNE PÉRIODE ».
// Ben : « la fonction permettant de consulter le nombre de macarons sur une période donnée n'affiche pas encore les
// macarons personnalisés avec le détail des logos et/ou couleurs. J'aimerais maintenant rendre cette fonction possible ».
//
// Mêmes commandes que le récap parfums (période, statut), mêmes critères que le pinceau v1549 (cmdPersonnalisation).
// HONNÊTETÉ DES CHIFFRES : la commande enregistre un nombre TOTAL de macarons personnalisés et une liste couleur →
// parfum SANS quantité : le récap ne fabrique jamais de quantité par couleur (D). Option cochée sans quantité :
// signalée, pas comptée pour 0 en silence (B).
//
// Vérifié aussi dans Chrome sans tête, vraie app, iPhone 390 px : 3 commandes personnalisées + 1 normale →
// « 🎨 168 mac. · 2 commandes », « 🖼️ 60 mac. · 2 commandes · 1 modèle créé », « 1 commande : quantité non
// renseignée », Rouge (2 cmd, « rouge » et « Rouge » fusionnés) → Framboise, Litchi ; liste des 3 commandes,
// chacune ouvre sa fiche ; aucune erreur JS.
const { APP } = require('./_extract');
const fs = require('fs'), path = require('path');
let pass = 0, fail = 0; const failures = [];
function check(l, c){ if(c){ pass++; } else { fail++; failures.push(l); } }
const fn = nom => { const i = APP.search(new RegExp('(async )?function ' + nom + '\\(')); if(i < 0) return ''; const j = APP.indexOf('\n}\n', i); return APP.slice(i, j + 3); };
const esc = x => String(x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const SRC = ['normTxt', '_orderRefDate', 'cmdPersonnalisation', 'periodePersoRecap', 'periodePersoHtml'].map(fn);
check('0. fonctions retrouvées', SRC.every(s => s.length > 30));
const M = new Function('esc', 'const qty = x => String(x); const fmtDate = d => "D" + d; const persoPastille = c => `<P:${c}>`;\n' + SRC.join('\n')
  + '\nreturn { periodePersoRecap, periodePersoHtml };')(esc);

const O = [
  { id:1, clientId:10, dateEvenement:'2026-12-18', perso:true, persoMacarons:48, persoCouleurs:[{couleur:'Bleu', parfum:'Vanille'}, {couleur:'Rouge', parfum:'Framboise'}], logo:true, persoLogoNb:60, forfaitCreationNb:1 },
  { id:2, clientId:11, dateEvenement:'2026-12-20', perso:true, persoMacarons:120, persoCouleurs:[{couleur:'Rose pâle', parfum:'Framboise'}, {couleur:'rouge', parfum:'Litchi'}, {couleur:'', parfum:''}] },
  { id:3, clientId:12, dateEvenement:'2026-12-22', logo:true, persoLogoNb:0, forfaitCreationNb:0 },
  { id:4, clientId:12, dateEvenement:'2026-12-23' },
  { id:5, clientId:13, date:'2026-12-05', perso:true, persoMacarons:0 },
];
const R = M.periodePersoRecap(O);

// ── A. Totaux ──
check('A. couleurs : 48 + 120 macarons, 3 commandes (dont 1 sans quantité)', R.couleurs.nbMac === 168 && R.couleurs.nbCmd === 3);
check('A. logo : 60 macarons, 2 commandes, 1 modèle créé sur 1 commande', R.logo.nbMac === 60 && R.logo.nbCmd === 2 && R.logo.forfaits === 1 && R.logo.nbCmdForfait === 1);
check('A. une commande sans personnalisation n\'apparaît pas', R.commandes.length === 4 && !R.commandes.some(c => c.id === 4));
check('A. commandes classées par date retenue (événement, sinon commande)', R.commandes.map(c => c.id).join() === '5,1,2,3');

// ── B. Options cochées sans quantité : signalées ──
check('B. couleurs cochées sans quantité → comptées à part', R.couleurs.sansQte === 1);
check('B. logo coché sans quantité ni modèle → compté à part', R.logo.sansQte === 1);
check('B. un logo avec seulement un forfait n\'est pas « sans quantité »', M.periodePersoRecap([{ id:9, logo:true, forfaitCreationNb:2 }]).logo.sansQte === 0);

// ── C. Couleurs : regroupées, parfums associés ──
const rouge = R.couleurs.parCouleur.find(e => e.couleur.toLowerCase() === 'rouge');
check('C. « Rouge » et « rouge » = une seule couleur, 2 commandes', R.couleurs.parCouleur.filter(e => e.couleur.toLowerCase() === 'rouge').length === 1 && rouge.nbCmd === 2);
check('C. parfums associés à la couleur', rouge.parfums.map(p => p.nom).sort().join() === 'Framboise,Litchi');
check('C. couleur la plus demandée d\'abord', R.couleurs.parCouleur[0] === rouge);
check('C. une ligne couleur/parfum vide est ignorée', R.couleurs.parCouleur.length === 3);
const R2 = M.periodePersoRecap([{ id:1, perso:true, persoMacarons:10, persoCouleurs:[{couleur:'Or', parfum:'Vanille'}, {couleur:'or', parfum:'Vanille'}] }]);
check('C. même couleur deux fois dans UNE commande : 1 commande, parfum compté 2 fois', R2.couleurs.parCouleur.length === 1 && R2.couleurs.parCouleur[0].nbCmd === 1 && R2.couleurs.parCouleur[0].parfums[0].n === 2);

// ── D. Aucune quantité inventée par couleur ──
// [v1552] La quantité par couleur existe désormais (saisie facultative). Sans saisie, elle n'est toujours pas inventée :
check('D. [v1552] sans quantité saisie : 0 macaron attribué à la couleur, commandes comptées « sans qté »', R.couleurs.parCouleur.every(e => e.nbMac === 0 && e.nbCmdSansQte === e.nbCmd));
const H = M.periodePersoHtml(R, { 10:{ nom:'Mairie du Mans' }, 11:{ nom:'Mariage Durand' } });
check('D. [v1552] l\'écran le dit en clair', /sans qté/.test(H) && /n'a pas été saisie/.test(H));

// ── E. Affichage ──
check('E. tuiles couleurs et logo', /🎨 Couleurs[\s\S]*168 mac\.[\s\S]*3 commandes/.test(H) && /🖼️ Logo[\s\S]*60 mac\.[\s\S]*2 commandes · 1 modèle créé/.test(H));
check('E. alerte quantité non renseignée (2 commandes)', /2 commandes : quantité non renseignée/.test(H));
check('E. chaque couleur avec sa pastille et ses parfums', /<P:Rouge>/.test(H) && /→ Framboise, Litchi/.test(H));
check('E. liste des commandes repliable, chacune ouvre sa fiche', /<details[\s\S]*Voir les 4 commandes personnalisées<\/summary>/.test(H) && /onclick="cmdView\(1\)"/.test(H) && /Mairie du Mans/.test(H) && /Sans client/.test(H));
check('E. détail par commande : quantités et couleur → parfum', /48 mac\. <span[^>]*>\(Bleu → Vanille, Rouge → Framboise\)/.test(H) && /60 mac\. logo · 1 modèle créé/.test(H));
check('E. aucune commande personnalisée → rien affiché', M.periodePersoHtml(M.periodePersoRecap([{ id:1 }]), {}) === '' && M.periodePersoHtml(null) === '');
check('E. échappement des saisies libres', /&lt;b&gt;/.test(M.periodePersoHtml(M.periodePersoRecap([{ id:1, perso:true, persoMacarons:2, persoCouleurs:[{ couleur:'<b>', parfum:'x' }] }]), {})));

// ── F. Câblage dans le récap par période ──
const pc = fn('cmdPeriodCompute');
check('F. mêmes commandes (période + statut) que le récap parfums', /periodePersoHtml\(periodePersoRecap\(inRange\), _cliById\)/.test(pc));
check('F. affiché sous le total macarons', pc.indexOf('${persoHtml}') > pc.indexOf('Total macarons'));
check('F. période sans parfum mais avec personnalisation : pas de plantage, encart affiché', /if\(!lignes\.length && !persoHtml\)/.test(pc) && /const maxQ = lignes\.length \? lignes\[0\]\[1\] : 0;/.test(pc));

// ── G. Version ──
const SW = fs.readFileSync(path.join(__dirname, '..', 'service-worker.js'), 'utf8');
check('G. APP_VERSION >= v1551', (m => !!m && +m[1] >= 1551)(APP.match(/const APP_VERSION = 'v(\d+)';/)));
check('G. cache du service worker incrémenté (>= v581)', (m => !!m && +m[1] >= 581)(SW.match(/const CACHE = 'sm-iphone-v(\d+)'/)));

failures.forEach(f => console.log('  ✗ ' + f));
console.log(`v1551 — ${pass} assertions OK, ${fail} en échec`);
if(fail) process.exit(1);
