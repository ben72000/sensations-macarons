'use strict';
// v1544 — DEMANDE DU SITE : COLLER LE MAIL → FICHE CLIENT + DEVIS PRÉ-REMPLI + MAIL TYPE.
// Ben : « copier-coller le mail client afin de créer automatiquement une fiche client ainsi que la
// génération automatique du devis associé avec la date de livraison, la quantité souhaitée, les parfums
// etc. et ensuite créer un mail type […] »
// Fixture : tests/fixtures-mail-site.txt = texte du formulaire tel que sur la capture de Ben (nom/e-mail/
// adresse remplacés), fautes du client comprises (« cofffret », « pop corn », « passion chocolat »).
//
// Vérifié aussi dans Chromium sans tête, app complète : Devis & Factures → « 📥 Demande du site » → coller
// → Analyser → écran de vérification (capture) → Créer → formulaire de devis pré-rempli (23/12/2026,
// 18:00, adresse, coffret 8 et 16 répartis 2×4 et 4×4 au prix de la grille, livraison 72000 5 €, notes
// avec le texte du client) → Enregistrer → devis « site » 57 €, aperçu ouvert, mail type exact ; 2e import
// même e-mail → client réutilisé (1 seule fiche), livraison 72230 → 10 €.
const fs = require('fs'), path = require('path');
const { APP } = require('./_extract');
let pass = 0, fail = 0; const failures = [];
function check(l, c){ if(c){ pass++; } else { fail++; failures.push(l); } }
const fn = m => { const i = APP.indexOf(m); if(i < 0) return ''; const j = APP.indexOf('\n}\n', i); return APP.slice(i, j + 3); };
const FLAVORS = ['Citron crémeux','Chocolat au lait','Chocolat noir','Framboise','Vanille','Pistache','Coco Rafaello','Cannelle noisette','Caramel beurre salé','Chocolat passion','Nocciolata','Coco citron vert','Praliné noisette','Popcorn','Café'];
const i0 = APP.indexOf('function _siteNorm('), i1 = APP.indexOf('// ── Écrans', i0);
const M = new Function('FLAVORS', APP.slice(i0, i1) + '\nreturn { parseMailSite, siteParfumCanon, siteCoffretsDepuisTexte, siteRepartition, siteDateISO, siteHeureDebut, siteZoneLivraison, siteClientExistant, mailDevisSiteCorps };')(FLAVORS);

// ── A. Le mail réel de Ben ──
const p = M.parseMailSite(fs.readFileSync(path.join(__dirname, 'fixtures-mail-site.txt'), 'utf8'), FLAVORS);
check('A. reconnu', p.reconnu === true);
check('A. nom, e-mail (minuscules), adresse', p.nom === 'Jeanne Testeuse' && p.email === 'jeanne.test@outlook.fr' && p.adresse === '12 rue des Tests 72000 Le Mans');
check('A. date jj/mm/aaaa → 2026-12-23 ; créneau « 18h à 20h » → 18:00', p.dateLivraison === '2026-12-23' && p.creneau === '18h à 20h' && p.heure === '18:00');
check('A. 2 coffrets malgré la faute « cofffret » : 8 et 16', p.coffrets.length === 2 && p.coffrets[0].taille === 8 && p.coffrets[1].taille === 16);
check('A. coffret 8 : praliné, pop corn, cannelle noisette, passion chocolat → noms de l\'app', JSON.stringify(p.coffrets[0].parfums) === JSON.stringify(['Praliné noisette','Popcorn','Cannelle noisette','Chocolat passion']) && !p.coffrets[0].inconnus.length);
check('A. coffret 16 : chocolat lait, nocciolata, caramel beurre salé, coco façon raffaello', JSON.stringify(p.coffrets[1].parfums) === JSON.stringify(['Chocolat au lait','Nocciolata','Caramel beurre salé','Coco Rafaello']) && !p.coffrets[1].inconnus.length);
check('A. livraison 72000 → Le Mans 8 € (v1545)', p.zone && p.zone.codePostal === '72000' && p.zone.prix === 8);

// ── B. Variantes probables ──
const cof = t => M.siteCoffretsDepuisTexte(t, FLAVORS);
let c = cof('2 coffrets de 6 : framboise / pistache / vanille');
check('B. « 2 coffrets de 6 » → nb 2, taille 6, 3 parfums', c.length === 1 && c[0].nb === 2 && c[0].taille === 6 && c[0].parfums.join() === 'Framboise,Pistache,Vanille');
c = cof('Deux coffrets de 16 macarons : café, chocolat noir');
check('B. nombre en lettres (« Deux »)', c[0].nb === 2 && c[0].parfums.join() === 'Café,Chocolat noir');
c = cof('coffret 25 macarons\n- citron\n- coco citron vert\n- pomme');
check('B. coco citron vert ≠ citron crémeux ; parfum inconnu signalé, jamais inventé', c[0].parfums.join() === 'Citron crémeux,Coco citron vert' && c[0].inconnus.join() === 'pomme');
check('B. orthographes du client', M.siteParfumCanon('Praline') === 'Praliné noisette' && M.siteParfumCanon('popcorn') === 'Popcorn' && M.siteParfumCanon('Coco Rafaello') === 'Coco Rafaello' && M.siteParfumCanon('chocolat au lait') === 'Chocolat au lait' && M.siteParfumCanon('caramel') === 'Caramel beurre salé' && M.siteParfumCanon('vanille de madagascar') === 'Vanille');
check('B. « coco citron » / « citron vert coco » → Coco citron vert (jamais Coco Rafaello)', M.siteParfumCanon('coco citron') === 'Coco citron vert' && M.siteParfumCanon('citron vert coco') === 'Coco citron vert');
check('B. rien de reconnu → null (jamais un parfum au hasard)', M.siteParfumCanon('surprise du chef') === null);
check('B. mail sans coffret ni date ni nom → non reconnu', M.parseMailSite('Bonjour, je voudrais des infos', FLAVORS).reconnu === false);
const p2 = M.parseMailSite('Name\nPaul\nE-mail\nPAUL@EX.FR\nPhone\n06 12 34 56 78\nChoisissez votre date de livraison\n5/1/2027\nMessage\nSans gluten svp', FLAVORS);
check('B. téléphone, date à un chiffre, message', p2.tel === '06 12 34 56 78' && p2.dateLivraison === '2027-01-05' && p2.message === 'Sans gluten svp' && p2.email === 'paul@ex.fr');

// ── C. Répartition, zones, client ──
check('C. répartition équitable : 8 / 4 → 2 chacun ; 8 / 3 → 3, 3, 2 (total respecté)', JSON.stringify(M.siteRepartition(8, ['a','b','c','d'])) === '{"a":2,"b":2,"c":2,"d":2}' && JSON.stringify(M.siteRepartition(8, ['a','b','c'])) === '{"a":3,"b":3,"c":2}');
check('C. livraison 72000/72100 → 8 €', M.siteZoneLivraison('Le Mans 72000').prix === 8 && M.siteZoneLivraison('rue X 72100 Le Mans').prix === 8);
check('C. livraison hors Le Mans → 12 € (72230, 72450, 75001)', M.siteZoneLivraison('Arnage 72230').prix === 12 && M.siteZoneLivraison('x 72450 y').prix === 12 && M.siteZoneLivraison('Paris 75001').prix === 12);
check('C. 72000 dans un autre nombre ne compte pas (720001)', M.siteZoneLivraison('lot 7200019 Arnage 72230').prix === 12);
check('C. sans code postal : « Le Mans » → 8 €, autre ville → 12 €, vide → rien', M.siteZoneLivraison('12 rue de la Paix, Le Mans').prix === 8 && M.siteZoneLivraison('Allonnes').prix === 12 && M.siteZoneLivraison('') === null);
check('C. anciennes zones 5/10/20 € supprimées', !/SITE_ZONES_LIVRAISON/.test(APP));
const clients = [{ id:1, nom:'A', email:'Jeanne.Test@outlook.fr' }, { id:2, nom:'B', tel:'+33 6 12 34 56 78' }, { id:3, nom:'Jeanne Testeuse' }];
check('C. client retrouvé par e-mail (casse ignorée)', M.siteClientExistant(clients, { email:'jeanne.test@outlook.fr' }).id === 1);
check('C. client retrouvé par téléphone (+33 / espaces ignorés)', M.siteClientExistant(clients, { tel:'06.12.34.56.78' }).id === 2);
check('C. JAMAIS par le nom seul (homonymes)', M.siteClientExistant(clients, { nom:'Jeanne Testeuse' }) === null);

// ── D. Mail type ──
const mail = M.mailDevisSiteCorps('Jeanne Testeuse', 'DEV-2026-001', '57,00');
check('D. mail type de Ben : salutation, numéro, montant', mail.startsWith('Bonjour Jeanne Testeuse,\n\nVeuillez trouver ci-dessous votre devis n° DEV-2026-001 d\'un montant de 57,00 €.'));
check('D. retrait gratuit, acompte 75 % ou règlement complet, Wero / virement, signature', /Le retrait est possible gratuitement/.test(mail) && /acompte de 75 % ou règlement complet/.test(mail) && /via Wero ou par virement classique/.test(mail) && /Bien cordialement,\nSensations Macarons$/.test(mail));
check('D. aperçu du devis : mail type si le devis vient du site', /\(d\.origine === 'site'\) \? mailDevisSiteCorps\(nomClient, d\.numero\|\|'', montantFmt\)/.test(fn('async function genererDevisDoc(')));
check('D. réouverture / envoi plus tard : mail type conservé', (APP.match(/modeleSite:\(d\.origine==='site'\)/g) || []).length === 3 && /opts\.modeleSite && !estFacture/.test(fn('function _prepDocPdfMail(')));

// ── E. Création ──
const creer = fn('async function importSiteCreer(');
check('E. client existant : champs VIDES complétés seulement, jamais écrasés', /if\(!exist\.email && p\.email\)/.test(creer) && /if\(!exist\.tel && p\.tel\)/.test(creer) && /if\(!exist\.adresse && p\.adresse\)/.test(creer));
check('E. nouveau client : vouvoiement', /politesse:'vous'/.test(creer));
check('E. devis pré-rempli par les fonctions d\'une saisie à la main (prix de la grille)', /addLine\('coffret'\)/.test(creer) && /setCoffretTaille\(i, c\.taille\)/.test(creer) && /addLine\('livraison'\)/.test(creer));
check('E. pré-remplissage seulement d\'un NOUVEAU document', /if\(opts\.prefill && !id && !_cmdDevisId\) o = \{ \.\.\.o, \.\.\.opts\.prefill \};/.test(fn('async function cmdForm(')));
const save = fn('async function saveCmd(');
check('E. devis marqué « site » seulement si nouveau ET même client que la demande', /const _depuisSite = !_cmdDevisId && !!\(_importSiteCtx && \+_importSiteCtx\.clientId === \+o\.clientId\);/.test(save));
check('E. après enregistrement : aperçu + mail ouverts (après le retour d\'historique)', save.indexOf("window.addEventListener('popstate', fin)") > 0 && save.indexOf("window.addEventListener('popstate', fin)") < save.indexOf('importSiteApresDevis(_nouveauDevisId)'));
check('E. bouton « 📥 Demande du site » dans Devis & Factures', /onclick="importSiteForm\(\)"[^>]*>📥 Demande du site/.test(APP));

// ── F. Livraison ──
check('F. APP_VERSION >= v1545', (m => !!m && +m[1] >= 1545)(APP.match(/const APP_VERSION = 'v(\d+)';/)));
const SW = fs.readFileSync(path.join(__dirname, '..', 'service-worker.js'), 'utf8');
check('F. cache du service worker incrémenté (>= v575)', (m => !!m && +m[1] >= 575)(SW.match(/const CACHE = 'sm-iphone-v(\d+)'/)));

console.log(`v1544 — ${pass} assertions OK, ${fail} en échec`);
if(fail){ failures.forEach(x => console.log('  ✗ ' + x)); process.exit(1); }
