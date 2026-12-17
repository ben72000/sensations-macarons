'use strict';
// v1543 — FICHE COMMANDE : PERSONNALISATION, LOGO ET COMMENTAIRES EN ÉVIDENCE.
// Ben : « Quand je clique sur le détail d'une commande j'aimerais voir présenté en évidence s'il y a des
// couleurs personnalisées, des logos et si j'ai ajouté un commentaire. En l'état je suis obligé
// d'appuyer sur Modifier commande pour voir le détail. »
// Avant : une seule ligne « Personnalisation couleurs : N macaron(s) · +X € » — X calculé à 0,25 € codé
// en dur (faux depuis la grille à 0,30 €) —, rien sur le logo ni sur le détail couleur → parfum, notes et
// commentaire tout en bas. Désormais : encart unique sous le paiement (cmdEncartPersoHtml), affiché
// seulement s'il y a quelque chose, montants calculés comme sur le devis et la facture.
//
// Vérifié aussi dans Chromium sans tête, app complète (fiche à 430 px de large, capture) : encart placé
// entre le paiement et les produits ; 40 macarons · 10,00 € (remise −2 €), pastilles Rose pâle → Framboise,
// Doré → Caramel beurre salé ; logo 150 × 0,80 € = 120 € tarif dégressif ; forfait 1 modèle 40 € ;
// commentaire client et notes ; aucune case sur une commande sans personnalisation ni note.
const { APP } = require('./_extract');
let pass = 0, fail = 0; const failures = [];
function check(l, c){ if(c){ pass++; } else { fail++; failures.push(l); } }
const fn = m => { const i = APP.indexOf(m); if(i < 0) return ''; const j = APP.indexOf('\n}\n', i); return APP.slice(i, j + 3); };
const money2 = x => Math.round((+x||0)*100)/100;
const euro = n => money2(n).toFixed(2).replace('.', ',') + ' €';
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;' }[c]));
const PAL = [ { jusqua:99, prix:1 }, { jusqua:300, prix:0.8 }, { jusqua:Infinity, prix:0.7 } ];
const deps = {
  money2, euro, esc,
  persoMontant: (n, rem, ctx) => money2(n * 0.30 - (+rem||0)),
  logoPrixUnitPour: (n, ctx) => (ctx && ctx.logoDegressif === false) ? 1 : (PAL.find(p => n <= p.jusqua) || PAL[2]).prix,
  logoMontantPour: (n, ctx) => money2(n * ((ctx && ctx.logoDegressif === false) ? 1 : (PAL.find(p => n <= p.jusqua) || PAL[2]).prix)),
  forfaitCreationPour: n => n * 40,
  persoPastille: c => `<span class="perso-dot" data-c="${c}"></span>`,
  // [v1552] la fiche lit aussi la somme des quantités par couleur : la VRAIE fonction, pas un bouchon
  persoCoulSomme: new Function(fn('function persoCoulSomme(') + '\nreturn persoCoulSomme;')(),
};
const noms = Object.keys(deps);
const enc = new Function(...noms, fn('function cmdEncartPersoHtml(') + '\nreturn cmdEncartPersoHtml;')(...noms.map(k => deps[k]));

const plein = { perso:true, persoMacarons:40, persoRemiseEur:2, persoCouleurs:[{ couleur:'Rose pâle', parfum:'Framboise' }, { couleur:'Doré', parfum:'Caramel' }],
  logo:true, persoLogoNb:150, logoDegressif:true, forfaitCreationNb:1, commentaireClient:'Merci !\nLivraison 14 h', notes:'Allergie : <aucun praliné>' };
const h = enc(plein);
// ── A. Contenu ──
check('A. couleurs : quantité et montant de la grille (40 × 0,30 − 2 = 10 €), remise affichée', /<b>40 macarons<\/b> · 10,00 €/.test(h) && /remise −2,00 €/.test(h));
check('A. couleurs : chaque couleur → parfum avec sa pastille', /data-c="Rose pâle"[^]*<b>Rose pâle<\/b>[^]*Framboise/.test(h) && /<b>Doré<\/b>[^]*Caramel/.test(h));
check('A. logo : quantité × prix unitaire = montant, mode de tarif', /<b>150 macarons<\/b> × 0,80 € = <b>120,00 €<\/b> · <span style="color:#3f7d52">tarif dégressif<\/span>/.test(h));
check('A. logo au prix de base (case décochée)', /× 1,00 € = <b>150,00 €<\/b> · prix de base/.test(enc({ persoLogoNb:150, logoDegressif:false })));
check('A. forfait création', /Forfait création : <b>1 modèle<\/b> · 40,00 €/.test(h));
check('A. commentaire client (imprimé) et notes (internes), clairement distingués', /💬 Commentaire pour le client[^]*imprimé sur le devis et la facture[^]*Merci !\nLivraison 14 h/.test(h) && /📝 Notes[^]*jamais imprimées[^]*Allergie/.test(h));
check('A. textes échappés', /&lt;aucun praliné&gt;/.test(h) && !/<aucun/.test(h));
// ── B. Cas limites ──
check('B. rien à montrer : aucun encart', enc({ lignes:[] }) === '' && enc({ notes:'   ', commentaireClient:'' }) === '' && enc(null) === '');
check('B. couleurs cochées sans quantité : signalé', /quantité non renseignée/.test(enc({ perso:true })));
check('B. logo coché sans quantité : signalé', /option cochée, quantité non renseignée/.test(enc({ logo:true })));
check('B. quantité couleurs sans détail couleur → parfum : signalé', /Détail couleur → parfum non renseigné/.test(enc({ persoMacarons:10 })));
check('B. notes seules : l\'encart s\'affiche quand même', /📝 Notes/.test(enc({ notes:'Livrer avant 10 h' })));
// ── C. Fiche ──
const cv = fn('async function cmdView(');
const iPay = cv.indexOf('💰 Paiement'), iEnc = cv.indexOf('${cmdEncartPersoHtml(o)}'), iProd = cv.indexOf("${blocks||'<p class=\"note\">Aucun produit.</p>'}");
check('C. encart juste sous le paiement, avant les produits', iPay > 0 && iEnc > iPay && iProd > iEnc);
check('C. ancienne ligne au prix codé en dur 0,25 € retirée', !/o\.persoMacarons\*0\.25/.test(cv));
check('C. notes et commentaire plus répétés en bas de fiche', !/<h3 style="font-size:1rem;margin:16px 0 6px">Notes<\/h3>/.test(cv) && !/💬 Commentaire pour le client <span/.test(cv));
check('C. pastille stylée dans l\'app', /\.perso-dot\{display:inline-block;width:14px;height:14px;border-radius:50%/.test(require('fs').readFileSync(require('path').join(__dirname, '..', 'index.html'), 'utf8')));
// ── D. Livraison ──
check('D. APP_VERSION >= v1543', (m => !!m && +m[1] >= 1543)(APP.match(/const APP_VERSION = 'v(\d+)';/)));
const SW = require('fs').readFileSync(require('path').join(__dirname, '..', 'service-worker.js'), 'utf8');
check('D. cache du service worker incrémenté (>= v573)', (m => !!m && +m[1] >= 573)(SW.match(/const CACHE = 'sm-iphone-v(\d+)'/)));
console.log(`v1543 — ${pass} assertions OK, ${fail} en échec`);
if(fail){ failures.forEach(x => console.log('  ✗ ' + x)); process.exit(1); }
