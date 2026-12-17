'use strict';
// v1538 — COMMENTAIRE POUR LE CLIENT SUR LE DEVIS ET LA FACTURE.
// Ben : « dans les devis et facture je puisse rajouter un champ libre permettant de laisser un
// commentaire lisible par le client ».
// Champ DISTINCT des « Notes » (notes de travail : allergies, livraison… jamais imprimées). Saisi sur la
// commande ou le devis, suit devis ↔ commande dans les deux sens, imprimé sur le devis et la facture
// (facture groupée : un commentaire par commande, référencé). Facture validée : bloc figé, la
// régénération de présentation reprend celui d'origine.
//
// Vérifié aussi dans Chromium sans tête, app complète : saisie/modification depuis la fiche commande et
// depuis un devis, aperçu devis et facture (texte échappé, retours à la ligne conservés), facture
// groupée (2 commentaires référencés), régénération d'une facture validée après modification du
// commentaire (original conservé), conversion devis → commande (commentaire repris).
// Au passage : le message mail du devis disait « (75% du montant totalAffiche) » — nom de variable
// imprimé tel quel chez le client ; corrigé en « (75% du montant total) ».
const { APP } = require('./_extract');
let pass = 0, fail = 0; const failures = [];
function check(l, c){ if(c){ pass++; } else { fail++; failures.push(l); } }
const fn = m => { const i = APP.indexOf(m); if(i < 0) return ''; const j = APP.indexOf('\n}\n', i); return APP.slice(i, j + 3); };
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
const max = (APP.match(/const COMMENTAIRE_CLIENT_MAX = (\d+);/) || [])[1];
const H = new Function('esc', 'COMMENTAIRE_CLIENT_MAX', fn('function commentaireClientNettoye(') + fn('function commentaireClientHtml(') + fn('function commentaireClientFige(')
  + '\nreturn { commentaireClientNettoye, commentaireClientHtml, commentaireClientFige };')(esc, +max);

// ── A. Rendu (fonctions pures) ──
check('A. aucun commentaire → aucun bloc', H.commentaireClientHtml([]) === '' && H.commentaireClientHtml([{ texte: '   \n ' }]) === '' && H.commentaireClientHtml([{ texte: null }]) === '');
const h1 = H.commentaireClientHtml([{ texte: 'Merci !\nLivraison à 14 h', ref: 'Commande 2026-001' }]);
check('A. un commentaire : bloc « Commentaire », texte, retours à la ligne conservés (pre-wrap)', /Commentaire<\/div>/.test(h1) && /Merci !\nLivraison à 14 h/.test(h1) && /white-space:pre-wrap/.test(h1));
check('A. un seul commentaire : pas de préfixe « Commande … »', !/Commande 2026-001/.test(h1));
check('A. texte du client échappé (jamais de HTML injecté dans le document)', /&lt;script&gt;/.test(H.commentaireClientHtml([{ texte: '<script>x</script>' }])) && !/<script>/.test(H.commentaireClientHtml([{ texte: '<script>x</script>' }])));
const h2 = H.commentaireClientHtml([{ texte: 'A', ref: 'Commande 1' }, { texte: '' , ref: 'Commande 2' }, { texte: 'C', ref: 'Commande 3' }]);
check('A. facture groupée : un commentaire par commande, référencé, les vides ignorés', /<b>Commande 1 :<\/b> A/.test(h2) && /<b>Commande 3 :<\/b> C/.test(h2) && !/Commande 2/.test(h2));
check('A. bloc jamais coupé entre deux pages', /break-inside:avoid/.test(h1));
check('A. nettoyage : espaces de fin de ligne, \\r\\n, bornes, longueur max', H.commentaireClientNettoye('  a  \r\nb \n ') === 'a\nb' && H.commentaireClientNettoye('x'.repeat(5000)).length === +max && +max >= 500);
check('A. bloc borné (<!--COMCLI-->…) et relu tel quel depuis un HTML émis', H.commentaireClientFige('<p>x</p>' + h1 + '<p>y</p>') === h1 && H.commentaireClientFige('<p>sans</p>') === '' && H.commentaireClientFige(null) === '');

// ── B. Saisie et stockage (aller-retours, leçon v1488) ──
check('B. formulaire : champ « 💬 Commentaire pour le client », prérempli, longueur bornée', /id="f_comClient"[^>]*maxlength="\$\{COMMENTAIRE_CLIENT_MAX\}"[^>]*>\$\{esc\(o\.commentaireClient\|\|''\)\}<\/textarea>/.test(APP));
check('B. « Notes » clairement présentées comme non imprimées', /Notes <span style="color:#9a8a82;font-weight:400">— pour toi, jamais imprimées sur le devis ni la facture<\/span>/.test(APP));
const save = fn('async function saveCmd(');
check('B. commande : enregistré (nettoyé)', /commentaireClient: commentaireClientNettoye\(val\('f_comClient'\)\)/.test(save));
check('B. devis : écrit', /commentaireClient: o\.commentaireClient \|\| '',   \/\/ \[v1538\]/.test(save));
check('B. devis : relu à la réouverture (sinon effacé au premier réenregistrement)', /commentaireClient:dv\.commentaireClient\|\|'',/.test(fn('async function cmdForm(')));
check('B. devis → commande : repris', /commentaireClient: d\.commentaireClient \|\| '',/.test(fn('async function docConvertToOrder(')));
check('B. commande → devis : repris', /commentaireClient: o\.commentaireClient \|\| ''/.test(APP));
// [v1543] Le commentaire est passé dans l'encart « Personnalisation & commentaires » en haut de la fiche.
check('B. fiche commande : commentaire affiché', /cmdEncartPersoHtml\(o\)/.test(fn('async function cmdView(')) && /'💬', 'Commentaire pour le client'/.test(fn('function cmdEncartPersoHtml(')));

// ── C. Documents ──
check('C. devis : bloc imprimé avant le pied légal', /\$\{commentaireClientHtml\(\[\{ texte: d\.commentaireClient \}\]\)\}\s*<div class="bas-final">/.test(fn('async function genererDevisDoc(')));
const gfm = fn('async function genererFactureMultiple(');
check('C. facture : bloc imprimé après les totaux, hors du bloc <!--REGL--> réécrit par la resynchronisation', /\$\{_acptMention\}\s*<\/div>\s*\$\{_comClientHtml\}\s*<div class="bas-final">/.test(gfm));
check('C. facture : un commentaire par commande facturée, référencé', /orders\.map\(o => \(\{ texte: o\.commentaireClient, ref: 'Commande ' \+ orderNumber\(o\) \}\)\)/.test(gfm));
check('C. facture VALIDÉE régénérée : bloc d\'origine, jamais le commentaire modifié depuis', /_factRegenCtx\s*\?\s*\(_factRegenCtx\.commentaireFige \|\| ''\)/.test(gfm) && /commentaireFige: commentaireClientFige\(d\.html\)/.test(fn('async function docRegenFactureFigee(')));
check('C. mail du devis : plus de « totalAffiche » imprimé chez le client', !/montant totalAffiche\)/.test(APP));

// ── D. Livraison ──
check('D. APP_VERSION >= v1538', (m => !!m && +m[1] >= 1538)(APP.match(/const APP_VERSION = 'v(\d+)';/)));
const SW = require('fs').readFileSync(require('path').join(__dirname, '..', 'service-worker.js'), 'utf8');
check('D. cache du service worker incrémenté (>= v568)', (m => !!m && +m[1] >= 568)(SW.match(/const CACHE = 'sm-iphone-v(\d+)'/)));

console.log(`v1538 — ${pass} assertions OK, ${fail} en échec`);
if(fail){ failures.forEach(x => console.log('  ✗ ' + x)); process.exit(1); }
