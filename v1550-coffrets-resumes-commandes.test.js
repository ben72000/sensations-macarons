'use strict';
// v1550 — COFFRETS IDENTIQUES RÉSUMÉS EN UNE LIGNE DANS LES COMMANDES.
// Ben : « actuellement dans mes commandes, quand j'ai une commande avec une multitude de coffrets identiques,
// ceux-ci sont détaillés. Je n'ai pas besoin de voir l'ensemble des coffrets si ceux-ci sont identiques. Je veux
// plutôt une ligne résumée de la commande pour visualiser rapidement l'ensemble et un chevron repliable pour voir
// chaque ligne et la modifier si besoin ».
//
// TROIS ÉCRANS : la carte de la liste (« 10 × Coffret 4 »), le détail (bloc résumé + « Voir et modifier les N
// coffrets un par un » avec ✏️ Modifier qui ouvre le formulaire sur CE coffret), le formulaire (ligne résumée +
// chevron ; déplié, chaque coffret se touche pour être modifié comme avant).
// PRÉSENTATION SEULE : une ligne par coffret reste la règle (v1510) ; rien d'affichage n'est enregistré.
// MÊME REGROUPEMENT QUE LES DEVIS/FACTURES (v1511) : l'écran et le document ne peuvent pas se contredire (B).
//
// Vérifié aussi dans Chrome sans tête, vraie app, iPhone 390 px : commande de 9 coffrets « 2 Chocolat 2 Vanille »
// + 1 « 3 Framboise 1 Citron » à 8 € + livraison → liste « 10 × Coffret 4 + Prestation : Livraison » ; détail :
// un bloc « 10 coffrets de 4 macarons · 9 coffrets / 1 coffret · 10 × 8 € = 80 € » + chevron ; formulaire :
// 2 cartes au lieu de 11 ; chevron → 10 cartes numérotées 1/10…10/10 ; « ✏️ Modifier » du 10e → formulaire
// ouvert et défilé sur lui ; dupliquer ×5 → une seule ligne « 5 coffrets » ; aucune erreur JS.
const { APP } = require('./_extract');
const fs = require('fs'), path = require('path');
let pass = 0, fail = 0; const failures = [];
function check(l, c){ if(c){ pass++; } else { fail++; failures.push(l); } }
const fn = nom => { const i = APP.search(new RegExp('(async )?function ' + nom + '\\(')); if(i < 0) return ''; const j = APP.indexOf('\n}\n', i); return APP.slice(i, j + 3); };
const money2 = x => Math.round((+x + Number.EPSILON) * 100) / 100;
const euro = x => money2(x).toFixed(2).replace('.', ',') + ' €';
const esc = x => String(x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// Prix « simplifiés » mais fidèles à la règle : base = prix saisi, net = base − remise %.
const lineTotalBase = ln => money2(+ln.prixUnitaireApplique || 0);
const lineTotal = ln => money2(lineTotalBase(ln) * (1 - (+ln.remisePct || 0) / 100));
const lineTotalBrut = lineTotalBase, lineTotalStored = lineTotal;

// [v1553] + sachetNbMac (familles de sachets).
const SRC = ['sachetNbMac','factListeFr','factCoffretFamille','factCoffretCompoCle','factCoffretCompoPhrase','factGrouperCoffrets',
  'cmdGrouperCoffrets','coffretsSousCompos','cmdCoffretVersDoc','cmdCoffretFamilleEdition','cmdGroupesEdition',
  'cmdGroupeEstOuvert','_coffretNbSaisi','drawCoffretGroupe','cmdResumeLibelles'].map(fn);
check('0. toutes les fonctions sont retrouvées', SRC.every(s => s.length > 40));
const mk = ctx => new Function('ctx','money2','euro','esc','lineTotalBase','lineTotal','lineTotalBrut','lineTotalStored',
  'let cmdLines = ctx.cmdLines; const _cmdGroupesOuverts = ctx.ouverts; const drawCoffretRepliee = (l,i)=>`<R${i}>`; const drawCoffretLine = (l,i)=>`<O${i}>`;\n'
  + SRC.join('\n') + '\nreturn { factGrouperCoffrets, factCoffretFamille, factCoffretCompoCle, cmdGrouperCoffrets, coffretsSousCompos, cmdCoffretVersDoc, cmdCoffretFamilleEdition, cmdGroupesEdition, drawCoffretGroupe, cmdResumeLibelles, setLines:l=>{cmdLines=l;} };')
  (ctx, money2, euro, esc, lineTotalBase, lineTotal, lineTotalBrut, lineTotalStored);

// Lignes au format ENREGISTRÉ (détail) et au format SAISIE (formulaire)
const doc = (pf, extra) => Object.assign({ type:'coffret', taille:4, parfums:Object.entries(pf).map(([nom,qte])=>({nom,qte})), prixUnitaireApplique:8, remisePct:0 }, extra||{});
const edt = (pf, extra) => Object.assign({ type:'coffret', taille:4, parfums:Object.assign({}, pf), prixUnitaireApplique:8, prixLibre:true, embMode:'standard', remisePct:0 }, extra||{});
const CV = { Chocolat:2, Vanille:2 }, FC = { Framboise:3, Citron:1 };
const M = mk({ cmdLines:[], ouverts:new Set() });

// ── A. Regroupement (PUR) ──
{
  const L = [...Array(9)].map(()=>doc(CV)).concat([doc(FC), { type:'prestation', isLivraison:true, montantHT:10 }]);
  const g = M.cmdGrouperCoffrets(L, M.factCoffretFamille, M.factCoffretCompoCle);
  check('A. 9 identiques + 1 variante, même format et prix → UN groupe de 10, puis la livraison', g.length === 2 && g[0].kind === 'groupe' && g[0].idx.length === 10 && g[1].kind === 'ligne' && g[1].i === 10);
}
{
  const fam = l=>String(l.prixUnitaireApplique), cmp = l=>JSON.stringify(l.parfums);
  const tousDiff = [doc(CV), doc(FC), doc({ Pistache:4 })];
  check('A. coffrets tous différents : aucun groupe (détaillés comme avant)', M.cmdGrouperCoffrets(tousDiff, fam, cmp).every(x => x.kind === 'ligne'));
  const prix = [doc(CV), doc(CV), doc(CV, { prixUnitaireApplique:10 }), doc(CV, { prixUnitaireApplique:10 })];
  const gp = M.cmdGrouperCoffrets(prix, fam, cmp);
  check('A. deux prix différents ne sont jamais fondus : 2 groupes distincts', gp.length === 2 && gp.every(x => x.kind === 'groupe' && x.idx.length === 2));
  const ordre = [{ type:'sachet' }, doc(CV), { type:'vrac' }, doc(CV)];
  const go = M.cmdGrouperCoffrets(ordre, fam, cmp);
  check('A. le groupe prend la place de son PREMIER coffret, l\'ordre du reste est conservé', go.map(x => x.kind === 'groupe' ? 'G' + x.idx.join('') : x.i).join() === '0,G13,2');
  check('A. clé de famille nulle → la ligne reste seule', M.cmdGrouperCoffrets([doc(CV), doc(CV)], () => null, cmp).every(x => x.kind === 'ligne'));
  check('A. tableau vide / absent : aucune erreur', M.cmdGrouperCoffrets(null, fam, cmp).length === 0);
}

// ── B. Détail de la commande = même regroupement que la facture ──
{
  const L = [doc(CV), doc({ Pistache:4 }, { prixUnitaireApplique:10 }), doc(CV), doc(FC), { type:'sachet' }, doc(CV), doc({ Pistache:4 }, { prixUnitaireApplique:10 })];
  const facture = M.factGrouperCoffrets(L).map(x => x.kind === 'groupe' ? 'G:' + x.lignes.map(l => L.indexOf(l)).join('') : 'L:' + L.indexOf(x.ln)).join();
  const ecran = M.cmdGrouperCoffrets(L, M.factCoffretFamille, M.factCoffretCompoCle)
    .map(x => x.kind === 'groupe' ? 'G:' + x.idx.join('') : 'L:' + x.i).join();
  check('B. écran et facture découpent la commande EXACTEMENT pareil', facture === ecran && /G:0235/.test(ecran) && /G:16/.test(ecran));
}

// ── C. Formulaire : famille en saisie ──
{
  const f = M.cmdCoffretFamilleEdition;
  check('C. coffret vide → pas de famille (il reste sous les yeux)', f(edt({})) === null && f(edt({ A:0 })) === null);
  check('C. « sans parfum » seul suffit à remplir', f(edt({}, { sansParfum:4 })) !== null);
  check('C. ouvert / replié : même famille', f(edt(CV)) === f(edt(CV, { repli:true })));
  check('C. prix, taille, remise changent la famille', [edt(CV, { prixUnitaireApplique:9 }), edt(CV, { taille:6 }), edt(CV, { remisePct:10 })].every(c => f(c) !== f(edt(CV))));
  // [v1553] Ben veut dupliquer et résumer les SACHETS comme les coffrets : un sachet a désormais sa famille ;
  // les autres types (vrac, événement…) n'en ont toujours pas.
  check('C. pas une autre ligne (vrac, événement)', f({ type:'vrac', parfums:CV }) === null && f({ type:'evenement', parfums:CV }) === null);
  const g = M.cmdGroupesEdition([edt(CV), edt(CV, { repli:true }), edt({}), edt({})]);
  check('C. deux coffrets vides fraîchement ajoutés ne sont pas résumés', g.length === 3 && g[0].kind === 'groupe' && g[1].kind === 'ligne' && g[2].kind === 'ligne');
}

// ── D. Ligne résumée du formulaire ──
{
  const lignes = [...Array(9)].map(()=>edt(CV, { repli:true })).concat([edt(FC, { repli:true })]);
  const ouverts = new Set();
  const R = mk({ cmdLines:lignes, ouverts });
  const g = R.cmdGroupesEdition(lignes)[0];
  const h = R.drawCoffretGroupe(g);
  check('D. fermé : une seule ligne, aucun coffret détaillé', !/<R\d|<O\d/.test(h) && /10 coffrets de 4 macarons/.test(h) && /▸/.test(h));
  check('D. le montant affiché est la SOMME des lignes (80 €), le prix unitaire est rappelé', /80,00 €/.test(h) && /8,00 € l'unité/.test(h));
  check('D. compositions détaillées, la plus fréquente d\'abord', h.indexOf('9 coffrets composés de 2 Chocolat et 2 Vanille') > 0 && h.indexOf('1 coffret composé de 3 Framboise et 1 Citron') > h.indexOf('9 coffrets'));
  check('D. le chevron rappelle la fonction du groupe', /onclick="cmdGroupeBasculer\(0\)"/.test(h));
  ouverts.add(g.cle);
  const ho = R.drawCoffretGroupe(g);
  check('D. déplié : les 10 coffrets, numérotés, chacun touchable comme avant', (ho.match(/<R\d+>/g) || []).length === 10 && /Coffret 10\/10/.test(ho) && /▾/.test(ho));
  check('D. chaque coffret déplié porte son repère (pour « ✏️ Modifier » depuis le détail)', [0, 5, 9].every(k => ho.includes(`id="cmdLn_${k}"`)));
  ouverts.clear(); delete lignes[3].repli;
  const hf = R.drawCoffretGroupe(g);
  check('D. un coffret OUVERT en modification force le groupe déplié (jamais caché)', /<O3>/.test(hf) && (hf.match(/<R\d+>/g) || []).length === 9);
  lignes[3].repli = true; lignes[1].parfums = { Chocolat:2, Vanille:1 };
  const hi = R.drawCoffretGroupe(R.cmdGroupesEdition(lignes)[0]);
  check('D. un coffret incomplet se signale sur la ligne fermée', /⚠ 1 coffret incomplet/.test(hi));
}

// ── E. Chevron : déplier / replier ──
{
  const src = fn('cmdGroupeBasculer');
  const lignes = [edt(CV, { repli:true }), edt(CV, { repli:true }), edt(CV, { repli:true })];
  const ouverts = new Set(); let draws = 0;
  const run = new Function('cmdLines','_cmdGroupesOuverts','drawLines','cmdGroupesEdition','cmdGroupeEstOuvert', src + '\nreturn cmdGroupeBasculer;')
    (lignes, ouverts, () => draws++, M.cmdGroupesEdition, (g, L) => ouverts.has(g.cle) || g.idx.some(j => !L[j].repli));
  run(2);
  check('E. toucher la ligne (depuis n\'importe quel coffret du groupe) la déplie', ouverts.size === 1 && draws === 1);
  delete lignes[1].repli;
  run(0);
  check('E. la retoucher replie tout, y compris un coffret resté ouvert', ouverts.size === 0 && lignes.every(l => l.repli === true) && draws === 2);
  check('E. un index hors groupe ne fait rien', (run(99), draws === 2));
}

// ── F. Dupliquer : le résultat se lit en une ligne ──
{
  const src = fn('dupliquerCoffret');
  const L = [edt(CV)]; const toasts = [];
  new Function('cmdLines','toast','drawLines','CMD_DUP_MAX', src + '\nreturn dupliquerCoffret;')(L, t => toasts.push(t), () => {}, 50)(0, 10);
  check('F. x10 : les 10 coffrets repliés, original compris', L.length === 10 && L.every(l => l.repli === true));
  check('F. le message annonce la ligne résumée', /10 coffrets identiques/.test(toasts[0]) && /résumés en une ligne/.test(toasts[0]));
  const g = M.cmdGroupesEdition(L);
  check('F. → une seule ligne « 10 coffrets » dans le formulaire', g.length === 1 && g[0].kind === 'groupe' && g[0].idx.length === 10);
}

// ── G. Carte de la liste ──
{
  const r = M.cmdResumeLibelles;
  check('G. « Coffret 4 » × 10 + livraison → « 10 × Coffret 4 + Prestation : Livraison »', r([...Array(10)].map(()=>'Coffret 4').concat(['Prestation : Livraison'])) === '10 × Coffret 4 + Prestation : Livraison');
  check('G. ordre de première apparition, libellé unique inchangé', r(['Coffret 6', 'Sachet ×3', 'Coffret 6', 'Coffret 4']) === '2 × Coffret 6 + Sachet ×3 + Coffret 4');
  check('G. vide : chaîne vide', r([]) === '' && r(null) === '');
  check('G. branchée dans la liste des commandes', /const resume = lignes\.length \? cmdResumeLibelles\(lignes\.map\(lineLabel\)\) : '—';/.test(APP));
}

// ── H. Câblage des écrans ──
const dl = fn('drawLines');
check('H. formulaire : les lignes passent par le regroupement', /cmdGroupesEdition\(cmdLines\)\.map\(/.test(dl) && /drawCoffretGroupe\(it\)/.test(dl));
check('H. formulaire : la carte d\'un coffret seul est inchangée (garde v1510)', /ln\.type==='coffret'\) return ln\.repli \? drawCoffretRepliee\(ln,i\) : drawCoffretLine\(ln,i\)/.test(dl));
const cf = fn('cmdForm');
check('H. ouverture du formulaire : groupes refermés, coffret ciblé ouvert puis amené à l\'écran',
  /_cmdGroupesOuverts\.clear\(\)/.test(cf) && /opts\.ouvrirLigne!=null && cmdLines\[\+opts\.ouvrirLigne\]\) delete cmdLines\[\+opts\.ouvrirLigne\]\.repli/.test(cf) && /getElementById\('cmdLn_'\+\(\+opts\.ouvrirLigne\)\)/.test(cf));
const cv = fn('cmdView');
check('H. détail : même regroupement que la facture', /cmdGrouperCoffrets\(lignes, factCoffretFamille, factCoffretCompoCle\)/.test(cv));
check('H. détail : chevron « un par un » + ✏️ Modifier qui vise CE coffret', /<details[^>]*><summary[^>]*>Voir et modifier les \$\{n\} \$\{nm\}s un par un<\/summary>/.test(cv) /* [v1553] coffrets OU sachets */ && /cmdForm\(\$\{id\},\{ouvrirLigne:\$\{g\.idx\[k\]\}\}\)/.test(cv));
check('H. détail : sous-total du groupe = somme des lignes enregistrées', /const total = money2\(L\.reduce\(\(a,l\)=>a\+lineTotalStored\(l\),0\)\)/.test(cv));
check('H. rien n\'est enregistré : cmdLinesToStored ignore l\'état des groupes', !/_cmdGroupesOuverts|cmdGroupe/.test(fn('cmdLinesToStored')));

// ── I. Version ──
const SW = fs.readFileSync(path.join(__dirname, '..', 'service-worker.js'), 'utf8');
check('I. APP_VERSION >= v1550', (m => !!m && +m[1] >= 1550)(APP.match(/const APP_VERSION = 'v(\d+)';/)));
check('I. cache du service worker incrémenté (>= v580)', (m => !!m && +m[1] >= 580)(SW.match(/const CACHE = 'sm-iphone-v(\d+)'/)));

failures.forEach(f => console.log('  ✗ ' + f));
console.log(`v1550 — ${pass} assertions OK, ${fail} en échec`);
if(fail) process.exit(1);
