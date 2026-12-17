'use strict';
// v1541 — GÉNÉRER LE DEVIS D'UNE COMMANDE EN UN CLIC, SANS ENLEVER LA COMMANDE.
// Ben : « Je veux qu'une commande puisse générer un devis via un bouton sans pour autant enlever la
// commande. Ainsi en allant dans le menu devis facture elle s'affiche directement via cette génération
// rapide. »
// Bouton « 📄 Devis » sur la fiche commande (toujours visible, même avec paiements — sauf sous-commande).
// Devis créé ACCEPTÉ et LIÉ (orderId) : jamais « en attente », dont le bouton « Convertir en commande »
// créerait un doublon. Un seul devis par commande : 2e clic → le même (remis à jour s'il est périmé).
// Au passage : constructeur UNIQUE du contenu (_champsDevisDepuisCommande) pour les 3 chemins
// commande → devis ; la régénération d'un devis périmé oubliait logo, grille, mentions, commentaire.
//
// Vérifié aussi dans Chromium sans tête, app complète : commande avec paiement → bouton présent → aperçu
// ouvert (250 €, logo 100 × 1,00 €, commentaire) ; commande intacte ; 2e clic : toujours 1 devis ;
// commande modifiée → même numéro, montant 320 €, logo 150 dégressif, commentaire à jour ; listé dans
// Devis & Factures « ✓ Accepté » ; fiche du devis sans « Convertir en commande » ; « Repasser en devis »
// (ancien chemin) toujours fonctionnel avec le constructeur commun.
const { APP } = require('./_extract');
let pass = 0, fail = 0; const failures = [];
function check(l, c){ if(c){ pass++; } else { fail++; failures.push(l); } }
const fn = m => { const i = APP.indexOf(m); if(i < 0) return ''; const j = APP.indexOf('\n}\n', i); return APP.slice(i, j + 3); };

// ── A. Constructeur unique (exécuté) ──
const champs = new Function(fn('function _champsDevisDepuisCommande(') + '\nreturn _champsDevisDepuisCommande;')();
const o = { clientId:3, date:'2026-11-20', lignes:[{ x:1 }], montant:250, persoLogoNb:100, forfaitCreationNb:1, logoDegressif:false,
  tarifRef:'2026-11-20', grilleId:'nov2026', ancienTarif:false, remiseTarifPro:true, acompteMention:false, cautionMention:false,
  commentaireClient:'Merci', persoMacarons:20, persoCouleurs:[{ couleur:'Rose' }], fraisLivraison:12, dateEvenement:'2026-12-05', notes:'interne' };
const c = champs(o, '2026-11-27');
const attendus = { clientId:3, montant:250, persoLogoNb:100, forfaitCreationNb:1, logoDegressif:false, logo:true, tarifRef:'2026-11-20', grilleId:'nov2026',
  remiseTarifPro:true, acompteMention:false, cautionMention:false, commentaireClient:'Merci', persoMacarons:20, fraisLivraison:12, dateEvenement:'2026-12-05' };
const manques = Object.keys(attendus).filter(k => JSON.stringify(c[k]) !== JSON.stringify(attendus[k]));
check('A. tout le contenu suit : logo, dégressif, grille, mentions, commentaire, perso, livraison (' + (manques.join(', ') || 'complet') + ')', manques.length === 0);
check('A. jamais les notes internes, le statut, le numéro ni le lien (propres à chaque chemin)', !('notes' in c) && !('statut' in c) && !('numero' in c) && !('orderId' in c));
check('A. commande sans grille : tarifRef retombe sur la date de la commande', champs({ date:'2026-10-01' }, '2026-11-27').tarifRef === '2026-10-01');

// ── B. Les trois chemins passent par lui ──
const gen = fn('async function cmdGenererDevis(');
const conf = fn('async function cmdToDevisConfirm(');
const regen = fn('async function devisRegenererDepuisCommande(');
check('B. « 📄 Devis » (nouveau)', /\.\.\._champsDevisDepuisCommande\(o, auj\)/.test(gen) && /\.\.\._champsDevisDepuisCommande\(o, today\(\)\)/.test(gen));
check('B. « Repasser en devis »', /\.\.\._champsDevisDepuisCommande\(o, auj\)/.test(conf));
check('B. régénération d\'un devis périmé (oubliait logo, grille, mentions, commentaire)', /\.\.\._champsDevisDepuisCommande\(o, today\(\)\)/.test(regen));
check('B. plus aucun constructeur recopié à la main', !/persoLogoNb:\+o\.persoLogoNb/.test(conf) && !/persoLogoNb: \+o\.persoLogoNb/.test(regen));

// ── C. Générer le devis ──
check('C. devis ACCEPTÉ et LIÉ à la commande (jamais « en attente » → pas de doublon à la conversion)', /type:'devis', statut:'accepte', numero, date:auj,/.test(gen) && /orderId:o\.id/.test(gen));
check('C. numéro de devis pris dans la suite des devis', /await nextDocNumero\('devis'\)/.test(gen));
check('C. la commande n\'est JAMAIS modifiée ni supprimée', !/db\.orders\.(update|delete|put)/.test(gen));
check('C. un seul devis par commande : l\'existant est rouvert', /const existant = cmdDevisLie\(docs, o\.id\);/.test(gen) && /dvId = existant\.id;/.test(gen));
check('C. existant périmé : remis à jour (même numéro, même statut)', /if\(_devisPerime\(existant, o\) \|\| existant\.perimeCommande\)\{\s*await db\.documents\.update\(dvId,/.test(gen) && !/statut/.test(gen.slice(gen.indexOf('if(_devisPerime'), gen.indexOf('} else {\n    const auj'))));
check('C. sous-commande refusée (le devis se fait depuis la mère)', /o\.commandeMereId!=null/.test(gen));
check('C. aperçu ouvert après le retour d\'historique de la fiche', gen.indexOf("addEventListener('popstate', fin)") > 0 && gen.indexOf("addEventListener('popstate', fin)") < gen.indexOf('genererDevisDoc(dvId)'));
const lie = new Function(fn('function cmdDevisLie(') + '\nreturn cmdDevisLie;')();
check('C. devis lié retrouvé (id texte toléré), devis non lié ignoré', lie([{ type:'devis', orderId:null }, { type:'devis', orderId:'7', id:2 }, { type:'facture', orderId:7 }], 7).id === 2 && lie([{ type:'devis', orderId:null }], 7) === null);

// ── D. Bouton ──
const ligne = APP.split('\n').find(l => l.includes('onclick="cmdGenererDevis(${id})"')) || '';
check('D. bouton « 📄 Devis » sur la fiche commande', /📄 Devis<\/button>/.test(ligne));
const iGen = ligne.indexOf("${o.commandeMereId!=null?'':`<button class=\"btn ghost\" onclick=\"cmdGenererDevis(");
const iPay = ligne.indexOf("${paiementsDe(o).length?'':");
check('D. visible même avec des paiements (hors de la condition de « Repasser en devis »)', iGen >= 0 && iPay > iGen);
check('D. l\'ancien bouton reste, renommé « 📝 Repasser en devis » (il enlève la commande)', /onclick="cmdToDevis\(\$\{id\}\)"[^>]*>📝 Repasser en devis/.test(ligne));

// ── E. Livraison ──
check('E. APP_VERSION >= v1541', (m => !!m && +m[1] >= 1541)(APP.match(/const APP_VERSION = 'v(\d+)';/)));
const SW = require('fs').readFileSync(require('path').join(__dirname, '..', 'service-worker.js'), 'utf8');
check('E. cache du service worker incrémenté (>= v571)', (m => !!m && +m[1] >= 571)(SW.match(/const CACHE = 'sm-iphone-v(\d+)'/)));

console.log(`v1541 — ${pass} assertions OK, ${fail} en échec`);
if(fail){ failures.forEach(x => console.log('  ✗ ' + x)); process.exit(1); }
