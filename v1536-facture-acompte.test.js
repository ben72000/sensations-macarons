'use strict';
// v1536 — FACTURE D'ACOMPTE. Ben : « Créer un bouton facture d'acompte ».
//
// Avant : un acompte n'existait que comme paiement ; aucun document à remettre au client.
// Après : bouton « 🧾 Facture d'acompte » (fiche commande, fiche devis accepté) → formulaire
// (encaissement existant / nouveau versement enregistré sur la commande / acompte à recevoir) →
// facture définitive, type 'acompte', numérotée dans la MÊME suite légale que les factures,
// inaltérable et non supprimable ; citée par la facture finale de la commande.
//
// Vérifié aussi hors de cette suite, dans Chromium sans tête, app complète : commande de 340 € avec
// un acompte de 100 € déjà encaissé → bouton présent, encaissement proposé par défaut ; 3 factures
// d'acompte (100 € encaissé, 50 € nouveau versement → paiement ajouté à la commande, 40 € à régler)
// → numéros 202611-24/25/26, la facture finale prend 202611-27 et cite les trois ; 200 € refusé
// (max 150 €) ; après validation de la facture finale, bouton absent ; fiche sans « Supprimer » et
// docDelete sans effet ; panneau « Factures d'acompte (3) » dans Devis & Factures ; aperçu ouvert
// après émission (course avec history.back() du formulaire corrigée) ; rendu A4 vérifié.
const fs = require('fs'), path = require('path');
const { APP } = require('./_extract');
let pass = 0, fail = 0; const failures = [];
function check(l, c){ if(c){ pass++; } else { fail++; failures.push(l); } }
const fn = nom => { const i = APP.search(new RegExp('(async )?function ' + nom + '\\(')); if(i < 0) return ''; const j = APP.indexOf('\n}\n', i); return APP.slice(i, j + 3); };
const money2 = x => Math.round((+x || 0) * 100) / 100;

// ── A. Fonctions pures ──
const env = new Function('money2', 'estReprise', 'docEstDefinitif',
  fn('docEstAcompte') + fn('acomptesDeCommande') + fn('acomptePaiementsLibres') + fn('acompteMaxFacturable') + fn('acompteRefus')
  + '\nreturn { docEstAcompte, acomptesDeCommande, acomptePaiementsLibres, acompteMaxFacturable, acompteRefus };')(
  money2, o => !!o.reprise, d => d && d.type==='facture' && (d.statut==='emise' || d.statut==='payee'));
const docs = [
  { id:1, type:'acompte', statut:'emise', orderId:7, montant:100, date:'2026-11-20', paiementIndex:0 },
  { id:2, type:'acompte', statut:'emise', orderId:'7', montant:40, date:'2026-11-22', paiementIndex:null },
  { id:3, type:'acompte', statut:'emise', orderId:8, montant:10 },
  { id:4, type:'facture', statut:'emise', orderIds:[7], montant:340 },
  { id:5, type:'devis', orderId:7 },
];
const a7 = env.acomptesDeCommande(docs, 7);
check('A. factures d\'acompte d\'une commande : les siennes seulement, ni facture ni devis, id texte toléré', a7.map(x=>x.id).join() === '1,2');
check('A. triées par date', env.acomptesDeCommande(docs.slice().reverse(), 7).map(x=>x.id).join() === '1,2');
const o = { id:7, montant:340, paiements:[
  { date:'2026-11-20', montant:100, moyen:'Virement', acompte:true },   // 0 : déjà facturé (doc 1)
  { date:'2026-11-21', montant:50, moyen:'Espèces' },                    // 1 : libre
  { date:'2026-11-22', montant:30, moyen:'CB', annule:true },            // 2 : annulé
  { date:'2026-11-22', montant:-30, correction:true },                   // 3 : contrepassation
  { date:'2026-11-23', montant:0 },                                      // 4 : vide
] };
const libres = env.acomptePaiementsLibres(o, a7);
check('A. paiements libres : ni déjà facturés, ni annulés, ni corrections, ni à zéro — index conservé', libres.length === 1 && libres[0].index === 1 && libres[0].montant === 50);
check('A. reste facturable = total − acomptes déjà facturés', env.acompteMaxFacturable(o, a7) === 200 && env.acompteMaxFacturable(o, []) === 340);
check('A. jamais négatif', env.acompteMaxFacturable({ montant:100 }, [{ montant:150 }]) === 0);
check('A. refus : commande de reprise, sous-commande, sans montant', !!env.acompteRefus({ montant:10, reprise:true }) && !!env.acompteRefus({ montant:10, commandeMereId:3 }) && !!env.acompteRefus({ montant:0 }));
check('A. refus : facture finale déjà validée (un acompte se facture AVANT)', /déjà sa facture validée/.test(env.acompteRefus({ montant:10 }, docs[3])));
check('A. accepté : brouillon de facture finale seulement, ou rien', env.acompteRefus({ montant:10 }, { type:'facture', statut:'brouillon' }) === '' && env.acompteRefus({ montant:10 }, null) === '');
check('A. une facture d\'acompte « brouillon » n\'existe pas : seules les émises comptent', env.docEstAcompte({ type:'acompte', statut:'emise' }) && !env.docEstAcompte({ type:'acompte', statut:'brouillon' }) && !env.docEstAcompte({ type:'facture', statut:'emise' }));

// ── B. Numérotation légale partagée ──
const nf = fn('nextFactureNumeroDefinitif');
check('B. garde-fou du compteur : factures d\'acompte comprises (jamais un numéro réutilisé)', /equals\('acompte'\)/.test(nf) && /factsDef\.concat\(acptDef\)/.test(nf));
const reset = fn('factCounterReset');
check('B. remise à zéro du compteur : bloquée / purge en tenant compte des factures d\'acompte', /equals\('acompte'\)/.test(reset) && /docEstAcompte\(f\)/.test(reset));
check('B. écran Documents : « numérotation verrouillée » dès une facture d\'acompte', /const nbDef=factures\.filter\(f=>docEstDefinitif\(f\)\)\.length \+ acomptesDocs\.length;/.test(fn('renderDocuments')));
const conf = fn('acompteConfirm');
check('B. numéro attribué par le compteur légal des factures, une seule fois, après confirmation', (conf.match(/nextFactureNumeroDefinitif\(\)/g) || []).length === 1 && conf.indexOf('confirm(') < conf.indexOf('nextFactureNumeroDefinitif()'));

// ── C. Émission ──
check('C. montant plafonné au reste facturable RELU EN BASE (pas la valeur affichée)', /const max = acompteMaxFacturable\(o, acpts\);/.test(conf) && /montant > max \+ 0\.009/.test(conf));
check('C. refus rejoué à l\'émission (facture finale validée entre-temps)', /const refus = acompteRefus\(/.test(conf));
check('C. encaissement existant déjà facturé : refusé', /Ce paiement a déjà sa facture d\\'acompte/.test(conf));
check('C. nouveau versement : date, date future et mode contrôlés', /Date de règlement obligatoire/.test(conf) && /date > today\(\)/.test(conf) && /Mode de paiement obligatoire/.test(conf));
check('C. nouveau versement enregistré comme un encaissement normal (registre, statut, coût figé, CA)', /o\.paiements = \(o\.paiements\|\|\[\]\)\.concat\(\[nouveau\]\)/.test(conf) && /syncPaymentFields\(o\)/.test(conf) && /figerCoutMatiere\(o\)/.test(conf) && /caInvalideCache\(\)/.test(conf));
check('C. le paiement ajouté est relié à sa facture (index)', /paiementIndex = o\.paiements\.length - 1;/.test(conf));
check('C. document : type acompte, émis, commande, montant, règlement, HTML figé', /type:'acompte', statut:'emise', numero, orderId:o\.id/.test(conf) && /regle, paiement, paiementIndex/.test(conf) && /html, createdAt/.test(conf));
check('C. aperçu ouvert APRÈS le retour d\'historique du formulaire (sinon refermé aussitôt)', conf.indexOf("addEventListener('popstate', fin)") > 0 && conf.indexOf("addEventListener('popstate', fin)") < conf.indexOf('openPrintView('));

// ── D. Le document ──
const ctxHtml = {
  money2, esc: s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;' }[c])),
  euro: n => (Math.round((+n||0)*100)/100).toFixed(2).replace('.', ',') + ' €', fmtDate: d => d ? d.split('-').reverse().join('/') : '',
  orderNumber: o => '2026-' + String(o.id).padStart(3, '0'), orderToLines: o => o.lignes || [],
  docRabaisTotal: () => ({ rabais:0, brutAbsolu:0, pct:0 }), factRowsHtml: () => '<tr><td>Pièce montée</td><td class="mt">340,00 €</td></tr>',
  cautionRowHtml: () => '', cmdEventBadge: () => '', factPersoLigne: () => '', factLogoLignes: () => '', factPersoBox: () => '',
  factRibAvisCol: () => '', factMentionsRetardB2B: () => '<div class="retard">pénalités</div>', factMentionMediateur: () => '',
  FACT_STYLE: '<style></style>', FACT_LOGO: 'data:,'
};
const noms = Object.keys(ctxHtml);
const build = new Function(...noms, fn('_acompteClientBloc') + fn('factureAcompteHtml') + fn('docEstAcompte') + fn('factAcomptesMentionHtml') + '\nreturn { factureAcompteHtml, factAcomptesMentionHtml };')(...noms.map(k => ctxHtml[k]));
const base = { e:{ nom:'Sensations Macarons', exploitant:'Benjamin', siret:'123', paiement:'Paiement à réception' }, client:{ nom:'Dupont', prenom:'Claire' },
  o:{ id:7, date:'2026-11-18', montant:340, dateEvenement:'2026-12-12', lignes:[{}] }, devisNumero:'DEV-2026-004', numero:'202611-24', dateISO:'2026-11-26',
  montant:100, dejaFacture:0, regle:true, paiement:{ date:'2026-11-20', moyen:'Virement' } };
const h1 = build.factureAcompteHtml(base);
check('D. titre « Facture d\'acompte », numéro, date d\'émission', /<div class="ftitre">Facture d'acompte<\/div>/.test(h1) && /Facture n° : <b>202611-24<\/b>/.test(h1) && /Date d'émission : 26\/11\/2026/.test(h1));
check('D. références : commande, devis accepté, livraison prévue', /Commande n° 2026-007 du 18\/11\/2026/.test(h1) && /Devis accepté n° DEV-2026-004/.test(h1) && /Livraison prévue le 12\/12\/2026/.test(h1));
check('D. rappel de la commande (désignation) et total commande', /Rappel de la commande 2026-007/.test(h1) && /Total commande 2026-007<\/td><td class="mt">340,00 €/.test(h1));
check('D. montant et pourcentage de l\'acompte', /Acompte \(29,4 %\)<\/span><span>100,00 €/.test(h1));
check('D. acompte encaissé : mention « acquitté », date et moyen', /ACOMPTE ACQUITTÉ — Réglé le 20\/11\/2026 par Virement/.test(h1) && !/À régler/.test(h1));
check('D. solde restant à facturer', /Solde restant à facturer<\/span><span>240,00 €/.test(h1));
check('D. mentions légales : TVA 293 B, retard, déduction sur la facture de solde', /article 293 B/.test(h1) && /pénalités/.test(h1) && /déduit de la facture de solde de la commande 2026-007/.test(h1));
check('D. aucun bloc <!--REGL--> (la resynchronisation des factures ne doit jamais le réécrire)', !/REGL/.test(h1) && !/Déjà réglé/.test(h1));
const h2 = build.factureAcompteHtml({ ...base, regle:false, paiement:null, dejaFacture:150, montant:40 });
check('D. acompte à recevoir : « À régler », conditions de paiement, pas d\'« acquitté »', /<b>À régler<\/b><\/span><span><b>40,00 €/.test(h2) && /Paiement à réception/.test(h2) && !/ACQUITTÉ/.test(h2));
check('D. acomptes déjà facturés déduits du solde restant', /Acompte\(s\) déjà facturé\(s\)<\/span><span>−150,00 €/.test(h2) && /Solde restant à facturer<\/span><span>150,00 €/.test(h2));
const h3 = build.factureAcompteHtml({ ...base, client:{ nom:'<script>' } });
check('D. nom du client échappé', /&lt;script&gt;/.test(h3) && !/<script>/.test(h3));

// ── E. Facture finale ──
const men = build.factAcomptesMentionHtml([{ type:'acompte', statut:'emise', numero:'202611-24', date:'2026-11-20', montant:100 }, { type:'acompte', statut:'emise', numero:'202611-25', date:'2026-11-22', montant:50 }]);
check('E. mention des factures d\'acompte (numéros, dates, montants)', /Factures d'acompte : n° 202611-24 du 20\/11\/2026 \(100,00 €\), n° 202611-25 du 22\/11\/2026 \(50,00 €\)/.test(men));
check('E. rien soustrait deux fois : la mention renvoie à « Déjà réglé »', /repris dans « Déjà réglé »/.test(men) && !/−/.test(men));
check('E. aucune facture d\'acompte : aucune mention', build.factAcomptesMentionHtml([]) === '');
const gfm = fn('genererFactureMultiple');
check('E. facture finale : mention placée HORS du bloc <!--REGL--> réécrit par la resynchronisation', /<!--\/REGL-->\s*\$\{_acptMention\}/.test(gfm));
check('E. seulement les acomptes des commandes facturées, émis au plus tard le jour de la facture', /_oidsF\.includes\(\+a\.orderId\)/.test(gfm) && /a\.date <= _emissionISO/.test(gfm));

// ── F. Intégration ──
const cv = fn('cmdView');
check('F. fiche commande : bouton « 🧾 Facture d\'acompte » (si possible) et liens vers les factures d\'acompte', /onclick="acompteForm\(\$\{id\}\)"/.test(cv) && /const _acptPossible = !acompteRefus\(/.test(cv) && /acomptesDeCommande\(_docs, id\)\.forEach/.test(cv));
const dopen = fn('docOpen');
check('F. fiche devis accepté : même bouton', /acompteForm\(\$\{d\.orderId\}\)/.test(dopen));
check('F. fiche facture d\'acompte : bandeau inaltérable, voir/imprimer, mail, sans « Supprimer »', /Facture d'acompte validée/.test(dopen) && /\(docEstDefinitif\(d\)\|\|docEstAcompte\(d\)\)\?'':/.test(dopen));
check('F. suppression refusée (même appelée directement)', /docEstDefinitif\(d\) \|\| docEstAcompte\(d\)/.test(fn('docDelete')));
check('F. commande citée par une facture d\'acompte : suppression refusée', /acomptesDeCommande\(await db\.documents\.where\('type'\)\.equals\('acompte'\)/.test(fn('cmdDeleteConfirm')));
check('F. aperçu et mail : libellé « Facture d\'acompte n° »', /'Facture d\\'acompte'/.test(fn('docApercu')) && /'Facture d\\'acompte'/.test(fn('docEnvoyerMail')) && /estAcompte\?'facture d\\'acompte':'facture'/.test(fn('_prepDocPdfMail')));
check('F. schéma des documents : type « acompte » reconnu (pas d\'alerte santé)', /enum:\['devis','facture','avoir','acompte'\]/.test(APP));
check('F. écran Devis & Factures : panneau des factures d\'acompte', /🧾 Factures d'acompte/.test(fn('renderDocuments')));
check('F. statut lisible : réglé / à régler', /d\.type==='acompte'\) return d\.regle \? '🧾 Acompte · réglé' : '🧾 Acompte · à régler'/.test(fn('docStatutLabel')));

// ── G. Hors des calculs « facture » ──
// Toutes les sommes/recherches de factures filtrent `type==='facture'` : une facture d'acompte n'y
// entre pas (pas de double comptage du CA facturé, « Facturer » ne la rouvre pas, la
// resynchronisation de statut ne la touche pas).
check('G. facture « vivante » d\'une commande : jamais une facture d\'acompte', /f\.type==='facture'/.test(fn('docFactureVivante')));
check('G. la recherche « facture existante » de Facturer ne lit que les factures', /where\('type'\)\.equals\('facture'\)\.toArray\(\);\s*\n\s*\/\/ \[v1522\]/.test(gfm));

// ── H. Livraison ──
check('H. APP_VERSION >= v1536', (m => !!m && +m[1] >= 1536)(APP.match(/const APP_VERSION = 'v(\d+)';/)));
const SW = fs.readFileSync(path.join(__dirname, '..', 'service-worker.js'), 'utf8');
check('H. cache du service worker incrémenté (>= v566)', (m => !!m && +m[1] >= 566)(SW.match(/const CACHE = 'sm-iphone-v(\d+)'/)));

console.log(`v1536 — ${pass} assertions OK, ${fail} en échec`);
if(fail){ failures.forEach(x => console.log('  ✗ ' + x)); process.exit(1); }
