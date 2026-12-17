'use strict';
// v1546 — MARQUER PAYÉE UNE FACTURE D'ACOMPTE « À RÉGLER ».
// Ben : « Je ne trouve pas de bouton pour déclarer comme payée la facture d'acompte dans la rubrique
// facture devis […] afin de pouvoir rapidement envoyer la facture d'acompte acquittée au client et
// de faire en sorte que cet argent soit déclaré comme versé et comptabilisé sur la commande ».
//
// Vérifié aussi dans Chromium sans tête, app complète :
//  • acompte 225 € « à régler » sur une commande de 300 € → bouton « 💳 Marquer payée » sur la carte ;
//    nouveau versement Virement → paiement ajouté à la commande (reste 75 €), facture « réglée »,
//    mention « ✔ ACOMPTE ACQUITTÉ — Réglé le … par Virement », « À régler » et la ligne de conditions
//    de paiement retirées, numéro et montant inchangés, aperçu ouvert prêt à envoyer, bouton disparu ;
//  • encaissement de 60 € déjà saisi sur la commande → proposé par défaut et RATTACHÉ : la commande
//    garde 1 seul paiement (pas de double comptage) ;
//  • versement de 30 € alors que la commande n'a plus que 10 € à encaisser → refusé, reste « à régler ».
const { APP } = require('./_extract');
const fs = require('fs'), path = require('path');
let pass = 0, fail = 0; const failures = [];
function check(l, c){ if(c){ pass++; } else { fail++; failures.push(l); } }
const fn = nom => { const i = APP.search(new RegExp('(async )?function ' + nom + '\\(')); if(i < 0) return ''; const j = APP.indexOf('\n}\n', i); return APP.slice(i, j + 3); };
const money2 = x => Math.round((+x || 0) * 100) / 100;
const esc = s => String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const fmtDate = d => d ? d.split('-').reverse().join('/') : '';

const M = new Function('money2', 'esc', 'fmtDate',
  fn('docEstAcompte') + fn('acomptesDeCommande') + fn('acomptePaiementsLibres') + fn('acompteHtmlAcquitte')
  + fn('acompteEncaissementsRattachables') + fn('acomptePayeeRefus')
  + '\nreturn { acompteHtmlAcquitte, acompteEncaissementsRattachables, acomptePayeeRefus, acomptesDeCommande };')(money2, esc, fmtDate);

// ── A. HTML : « À régler » → « ACOMPTE ACQUITTÉ » ──
const avant = '<div class="grand"><div class="lg total"><span>Acompte (75 %)</span><span>225,00 €</span></div>'
  + '<div class="lg"><span><b>À régler</b></span><span><b>225,00 €</b></span></div>'
  + '<div class="lg"><span>Solde restant à facturer</span><span>75,00 €</span></div></div>'
  + '<div class="legal-bloc"><div class="tva">TVA non applicable</div>'
  + '<div class="paiement">Cet acompte sera déduit de la facture de solde de la commande C-12.</div>\n           <div class="paiement">Paiement par virement ou Wero</div>'
  + '<div class="mentions">…</div></div>';
const apres = M.acompteHtmlAcquitte(avant, { date:'2026-12-01', moyen:'Virement' });
check('A. mention « ACOMPTE ACQUITTÉ » avec date et moyen', /<div class="acquit">✔ ACOMPTE ACQUITTÉ — Réglé le 01\/12\/2026 par Virement\.<\/div>/.test(apres));
check('A. « À régler » retiré', !/À régler/.test(apres));
check('A. conditions de paiement (version à régler seulement) retirées, mention de déduction gardée', !/Paiement par virement ou Wero/.test(apres) && /Cet acompte sera déduit de la facture de solde de la commande C-12\./.test(apres));
check('A. montants, solde et mentions légales inchangés', /225,00 €/.test(apres) && /Solde restant à facturer<\/span><span>75,00 €/.test(apres) && /TVA non applicable/.test(apres) && /<div class="mentions">…<\/div>/.test(apres));
check('A. déjà acquittée : rien ne change (idempotent)', M.acompteHtmlAcquitte(apres, { date:'2026-12-02', moyen:'Carte' }) === apres);
check('A. ligne « À régler » introuvable : HTML rendu tel quel', M.acompteHtmlAcquitte('<p>x</p>', {}) === '<p>x</p>');
check('A. moyen échappé', /par &lt;b&gt;\./.test(M.acompteHtmlAcquitte(avant, { moyen:'<b>' })));
check('A. même mention que la facture d\'acompte émise réglée d\'emblée', /✔ ACOMPTE ACQUITTÉ — Réglé\$\{pay\.date\?` le \$\{fmtDate\(pay\.date\)\}`:''\}\$\{pay\.moyen\?` par \$\{esc\(pay\.moyen\)\}`:''\}\./.test(fn('factureAcompteHtml')));

// ── B. Encaissements rattachables (pas de double comptage) ──
const docs = [{ id:1, type:'acompte', statut:'emise', orderId:7, montant:100, paiementIndex:0, regle:true },
              { id:2, type:'acompte', statut:'emise', orderId:7, montant:60, paiementIndex:null }];
const o = { id:7, montant:300, paiements:[
  { date:'2026-11-20', montant:100, moyen:'Virement' },   // 0 : déjà à la facture d'acompte 1
  { date:'2026-11-29', montant:60, moyen:'Wero' },         // 1 : libre, même montant → rattachable
  { date:'2026-11-29', montant:50, moyen:'Carte' },        // 2 : libre, autre montant
  { date:'2026-11-30', montant:60, moyen:'Carte', annule:true } ] };
const ra = M.acompteEncaissementsRattachables(o, M.acomptesDeCommande(docs, 7), docs[1]);
check('B. seul l\'encaissement libre du même montant est proposé', ra.length === 1 && ra[0].index === 1);
check('B. montant comparé au centime', M.acompteEncaissementsRattachables({ paiements:[{ montant:60.004 }, { montant:60.02 }] }, [], { montant:60 }).length === 1);

// ── C. Refus ──
check('C. refus : pas une facture d\'acompte, non émise, déjà réglée, commande absente, sans montant',
  !!M.acomptePayeeRefus({ type:'facture', statut:'emise' }, o) && !!M.acomptePayeeRefus({ type:'acompte', statut:'brouillon' }, o)
  && /déjà réglée/.test(M.acomptePayeeRefus(docs[0], o)) && !!M.acomptePayeeRefus(docs[1], null)
  && !!M.acomptePayeeRefus({ type:'acompte', statut:'emise', montant:0 }, o));
check('C. accepté : acompte émis à régler avec sa commande', M.acomptePayeeRefus(docs[1], o) === '');

// ── D. Écriture : sur la commande, puis la facture ──
const conf = fn('acompteMarquerPayeeConfirm');
check('D. tout est relu en base avant d\'écrire (refus re-contrôlé)', /db\.documents\.get\(\+id\)/.test(conf) && /acomptePayeeRefus\(d, o\)/.test(conf));
check('D. nouveau versement : paiement « acompte » ajouté à la commande + champs resynchronisés + CA invalidé',
  /concat\(\[\{ date, montant:mt, moyen, acompte:true \}\]\)/.test(conf) && /syncPaymentFields\(o\)/.test(conf) && /caInvalideCache\(\)/.test(conf) && /db\.orders\.update\(o\.id, \{paiements:o\.paiements/.test(conf));
check('D. nouveau versement : refusé s\'il dépasse ce qu\'il reste à encaisser', /mt > orderBalance\(o\) \+ 0\.009/.test(conf));
check('D. date future et moyen absent refusés', /date > today\(\)/.test(conf) && /Mode de paiement obligatoire/.test(conf));
check('D. encaissement existant : rattaché par son index, sans nouvel encaissement', /paiementIndex = p\.index/.test(conf) && conf.indexOf('paiementIndex = p.index') < conf.indexOf('} else {'));
check('D. facture : regle + paiement + index + HTML acquitté (numéro et montant jamais réécrits)',
  /db\.documents\.update\(d\.id, \{ regle:true, paiement, paiementIndex, html \}\)/.test(conf) && !/numero\s*:/.test(conf.slice(conf.indexOf('db.documents.update'))));
check('D. aperçu rouvert après le retour du formulaire, mail prêt', /_retourEnCours/.test(conf) && /_prepDocPdfMail\(html/.test(conf) && /openPrintView\(html/.test(conf));
check('D. formulaire : encaissement existant proposé par défaut s\'il y en a un', /sel\.value = rattach\.length \? `p\$\{rattach\[rattach\.length-1\]\.index\}` : 'nouveau'/.test(fn('acompteMarquerPayee')));

// ── E. Boutons ──
const rd = fn('renderDocuments');
check('E. carte de la liste : « 💳 Marquer payée » sur l\'acompte à régler seulement', /\$\{docEstAcompte\(d\) && !d\.regle \? `[^`]*acompteMarquerPayee\(\$\{d\.id\}\)[^`]*💳 Marquer payée/.test(rd));
check('E. fiche du document : bouton à la place de « encaisse-le depuis la commande »', /closeModal\(\);acompteMarquerPayee\(\$\{d\.id\}\)/.test(APP) && !/encaisse-le depuis la commande quand il arrive/.test(APP));
check('E. le bouton des factures ne s\'applique pas aux acomptes (docMarkPaid refuse le type)', /d\.type!=='facture'/.test(fn('docMarkPaid')));

// ── F. Version ──
const SW = fs.readFileSync(path.join(__dirname, '..', 'service-worker.js'), 'utf8');
check('F. APP_VERSION >= v1546', (m => !!m && +m[1] >= 1546)(APP.match(/const APP_VERSION = 'v(\d+)';/)));
check('F. cache du service worker incrémenté (>= v576)', (m => !!m && +m[1] >= 576)(SW.match(/const CACHE = 'sm-iphone-v(\d+)'/)));

failures.forEach(f => console.log('  ✗ ' + f));
console.log(`v1546 — ${pass} assertions OK, ${fail} en échec`);
if(fail) process.exit(1);
