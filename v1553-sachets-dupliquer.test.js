'use strict';
// v1553 — SACHETS : DUPLIQUER, MODIFIER, RÉSUMER COMME LES COFFRETS + 1 À 3 MACARONS SANS BLOCAGE.
// Ben : « Peux-tu me rajouter l'option de dupliquer et modifier les commandes de sachets de macarons ? Cette option
// est déjà disponible sur les coffrets. Regarde ce qui est déjà mis en place et ajoute cette option aux sachets.
// De plus les sachets sont de 1 à 3 macarons. Merci de faire en sorte que je puisse choisir moins de 3 macarons sur
// ce format sans bloquer sous prétexte que la capacité maximale du format ne soit pas atteinte ».
//
// CE QUI EXISTAIT POUR LES COFFRETS ET QUE LES SACHETS REPRENNENT (mêmes fonctions, pas une copie) :
//   v1510 ⧉ Dupliquer + carte repliée · v1547 « appliquer aux identiques » · v1550 ligne résumée + chevron (formulaire,
//   détail, liste) · v1511 une ligne « N … composés de … » sur devis/factures.
// RÈGLE NOUVELLE : le TYPE entre dans la clé de groupe → jamais un sachet fondu avec un coffret ; la « taille » d'un
// sachet est son nombre de macarons → un sachet de 2 et un de 3 ne se fondent pas non plus.
// 1, 2 ou 3 macarons = sachet valide (compteur VERT) ; seuls 0 et 4+ sont refusés.
const { APP } = require('./_extract');
const fs = require('fs'), path = require('path');
let pass = 0, fail = 0; const failures = [];
function check(l, c){ if(c){ pass++; } else { fail++; failures.push(l); } }
const fn = nom => { const i = APP.search(new RegExp('(async )?function ' + nom + '\\(')); if(i < 0) return ''; const j = APP.indexOf('\n}\n', i); return APP.slice(i, j + 3); };
const cst = nom => (APP.match(new RegExp('const ' + nom + ' = [^;]*;')) || [''])[0];
const money2 = x => Math.round((+x + Number.EPSILON) * 100) / 100;
const euro = x => money2(x).toFixed(2).replace('.', ',') + ' €';
const esc = x => String(x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// Prix modèles, INDÉPENDANTS de l'app : sachet = 2,50 €/macaron, coffret = prix saisi ; remise de ligne en %.
const nbObj = l => Object.values(l.parfums || {}).reduce((a, q) => a + (+q || 0), 0) + (+l.sansParfum || 0);
const nbArr = l => (l.parfums || []).reduce((a, p) => a + (+p.qte || 0), 0) + (+l.sansParfum || 0);
const brut = l => l.type === 'sachet' ? money2(2.5 * (Array.isArray(l.parfums) ? nbArr(l) : nbObj(l))) : money2(+l.prixUnitaireApplique || 0);
const net = l => money2(brut(l) * (1 - (+l.remisePct || 0) / 100));

const NOMS = ['sachetNbMac','sachetNbValide','factListeFr','factRemiseSubHtml','factCoffretFamille','factCoffretCompoCle','factCoffretCompoPhrase',
  'factGrouperCoffrets','factGroupeCoffretRows','factRowsHtml','cmdGrouperCoffrets','coffretsSousCompos','cmdCoffretVersDoc',
  'cmdCoffretFamilleEdition','cmdGroupesEdition','cmdGroupeEstOuvert','_coffretNbSaisi','drawCoffretGroupe','drawSachetRepliee',
  'coffretSignature','coffretJumeaux','coffretAppliquerAuxJumeaux','cmdReplierCoffretsSiNombreux','dupliquerCoffret'];
const SRC = NOMS.map(fn);
check('0. toutes les fonctions sont retrouvées dans app.js', SRC.every(s => s.length > 40));
const CONSTS = ['SACHET_MAX','SACHET_MIN','COFFRET_SIG_IGNORE','CMD_DUP_MAX'].map(cst);
check('0. constantes SACHET_MAX = 3, SACHET_MIN = 1 présentes', /SACHET_MAX = 3;/.test(CONSTS[0]) && /SACHET_MIN = 1;/.test(CONSTS[1]));

function monter(ctx){
  return new Function('ctx','money2','euro','esc','lineTotalBase','lineTotal','lineTotalBrut','lineTotalStored','lineRemiseEuro','factLineRows','estLigneLivraison','toast','drawLines',
    CONSTS.join('\n') + '\nlet cmdLines = ctx.cmdLines; const _cmdGroupesOuverts = ctx.ouverts;'
    + ' const drawCoffretRepliee=(l,i)=>`<RC${i}>`, drawCoffretLine=(l,i)=>`<OC${i}>`, drawSachetLine=(l,i)=>`<OS${i}>`;\n'
    + SRC.join('\n') + '\nreturn {' + NOMS.join(',') + ', setLines:l=>{cmdLines=l;} };')
    (ctx, money2, euro, esc, brut, net, brut, net, l => money2(brut(l) - net(l)),
     (ln, b) => `<tr data-single="${esc(ln.type)}"><td>${esc(ln.type)}</td></tr>`, l => !!(l && l.isLivraison),
     t => ctx.toasts.push(t), () => { ctx.draws = (ctx.draws || 0) + 1; });
}
const nouveau = lignes => { const ctx = { cmdLines: lignes, ouverts: new Set(), toasts: [] }; return { ctx, M: monter(ctx) }; };
const sac = (pf, extra) => Object.assign({ type:'sachet', parfums:Object.assign({}, pf) }, extra || {});           // forme SAISIE
const sacDoc = (pf, extra) => Object.assign({ type:'sachet', parfums:Object.entries(pf).map(([nom, qte]) => ({ nom, qte })), remisePct:0 }, extra || {}); // ENREGISTRÉE
const cof = (pf, extra) => Object.assign({ type:'coffret', taille:4, parfums:Object.assign({}, pf), prixUnitaireApplique:8, prixLibre:true, embMode:'standard', remisePct:0 }, extra || {});
const clone = x => JSON.parse(JSON.stringify(x));

// ── A. 1 à 3 macarons : tous valides ──
{
  const { M } = nouveau([]);
  check('A. nombre de macarons : saisie (objet) et enregistré (tableau), sans parfum compris',
    M.sachetNbMac(sac({ Caramel:1, Pistache:1 })) === 2 && M.sachetNbMac(sacDoc({ Caramel:2 }, { sansParfum:1 })) === 3 && M.sachetNbMac(null) === 0);
  check('A. 1, 2 et 3 macarons sont VALIDES (3 est un plafond, pas une cible)', [1, 2, 3].every(M.sachetNbValide));
  check('A. 0 et 4+ ne le sont pas', !M.sachetNbValide(0) && !M.sachetNbValide(4));
}

// ── B. Dupliquer un sachet ──
{
  const L = [cof({ A:4 }), sac({ Caramel:1, Framboise:1 }, { remisePct:10 }), { type:'vrac' }];
  const { ctx, M } = nouveau(L);
  const ok = M.dupliquerCoffret(1, 5);
  check('B. ×5 → 5 sachets au total, insérés juste après l\'original', ok === true && L.length === 7 && L.slice(1, 6).every(l => l.type === 'sachet') && L[6].type === 'vrac' && L[0].type === 'coffret');
  const sansRepli = c => { const x = clone(c); delete x.repli; return JSON.stringify(x); };
  check('B. copies IDENTIQUES (parfums, 2 macarons, remise) et toutes repliées, original compris', L.slice(1, 6).every(c => c.repli === true && sansRepli(c) === sansRepli(L[1])));
  if(L[3] && L[3].parfums) L[3].parfums.Pistache = 1;
  check('B. copies INDÉPENDANTES : en modifier une ne touche pas les autres', L[3]?.parfums?.Pistache === 1 && L[1]?.parfums?.Pistache === undefined && L[4]?.parfums?.Pistache === undefined);
  check('B. message « 5 sachets identiques : 4 copies »', /5 sachets identiques/.test(ctx.toasts[0] || '') && /4 copies/.test(ctx.toasts[0] || ''));
  const un = nouveau([sac({ Caramel:1 })]); un.M.dupliquerCoffret(0, 3);
  check('B. un sachet d\'UN SEUL macaron se duplique (aucune exigence de le remplir jusqu\'à 3)', un.ctx.cmdLines.length === 3);
  const vide = nouveau([sac({})]);
  check('B. sachet vide : refusé, rien ajouté', vide.M.dupliquerCoffret(0, 3) === false && vide.ctx.cmdLines.length === 1 && /Compose d'abord le sachet/.test(vide.ctx.toasts[0]));
  const trop = nouveau([sac({ Caramel:4 })]);
  check('B. sachet de 4 : refusé (1 à 3 macarons)', trop.M.dupliquerCoffret(0, 3) === false && trop.ctx.cmdLines.length === 1 && /1 à 3 macarons/.test(trop.ctx.toasts[0]));
  const vr = nouveau([{ type:'vrac', parfums:{ A:3 } }]);
  check('B. un vrac ne se duplique toujours pas', vr.M.dupliquerCoffret(0, 3) === false && vr.ctx.cmdLines.length === 1);
  const co = nouveau([cof({ A:2, B:2 })]); co.M.dupliquerCoffret(0, 4);
  check('B. coffret : comportement inchangé (« 4 coffrets identiques »)', co.ctx.cmdLines.length === 4 && /4 coffrets identiques/.test(co.ctx.toasts[0]));
}

// ── C. Modifier un sachet dupliqué : « appliquer aux sachets identiques » ──
{
  const { M } = nouveau([]);
  const sig = M.coffretSignature;
  check('C. un sachet a une empreinte ; ouvert/replié et ordre des parfums sans effet', sig(sac({ A:1, B:2 })) !== '' && sig(sac({ A:1, B:2 })) === sig(sac({ B:2, A:1 }, { repli:true })));
  check('C. sachet ≠ coffret, même composition', sig(sac({ A:2, B:2 })) !== sig({ type:'coffret', parfums:{ A:2, B:2 } }));
  const L = [sac({ A:2 }), sac({ A:2 }, { repli:true }), cof({ A:2 }), sac({ A:2 }, { repli:true }), sac({ A:3 })];
  check('C. jumeaux d\'un sachet = les sachets identiques seulement', M.coffretJumeaux(L, 0, L[0]).join() === '1,3');
  const L2 = clone(L); L2[0].parfums = { A:1, B:1 };
  const n = M.coffretAppliquerAuxJumeaux(L2, 0, M.coffretJumeaux(L2, 0, L[0]), 3);
  check('C. « Oui, à tous » : les 2 autres sachets suivent, le coffret et le sachet différent non',
    n === 2 && sig(L2[1]) === sig(L2[0]) && sig(L2[3]) === sig(L2[0]) && L2[2].type === 'coffret' && L2[4].parfums.A === 3);
  check('C. chaque sachet recopié garde son état replié', L2[1].repli === true && L2[3].repli === true);
  const L3 = clone(L); L3[0].parfums = { A:1 };
  check('C. « 1 » (défaut) : ce sachet seulement', M.coffretAppliquerAuxJumeaux(L3, 0, M.coffretJumeaux(L3, 0, L[0]), 1) === 0 && L3[1].parfums.A === 2);
}

// ── D. Formulaire : ligne résumée ──
{
  const lignes = [...Array(9)].map(() => sac({ Caramel:1, Vanille:1 }, { repli:true })).concat([sac({ Pistache:2 }, { repli:true }), sac({ Caramel:3 }, { repli:true }), cof({ Caramel:1, Vanille:1 }, { taille:2, prixUnitaireApplique:5 })]);
  const { ctx, M } = nouveau(lignes);
  const G = M.cmdGroupesEdition(lignes);
  check('D. 10 sachets de 2 → UN groupe ; le sachet de 3 et le coffret restent seuls', G.length === 3 && G[0].kind === 'groupe' && G[0].idx.length === 10 && G[1].kind === 'ligne' && G[1].i === 10 && G[2].i === 11);
  check('D. la clé du groupe porte le type', /^sachet§/.test(G[0]?.cle || '') && G[0]?.type === 'sachet');
  // Garde : si le regroupement ne produit pas de groupe, on dessine un groupe factice vide de sens plutôt que planter.
  const G0 = G[0]?.kind === 'groupe' ? G[0] : { kind:'groupe', cle:'?', idx:[0] };
  const h = M.drawCoffretGroupe(G0);
  check('D. fermé : « 10 sachets de 2 macarons », aucune carte détaillée', /10 sachets de 2 macarons/.test(h) && !/<RC|<OC|<OS|<RS/.test(h) && /▸/.test(h));
  check('D. total = SOMME des lignes (10 × 5 € = 50 €), prix unitaire rappelé', /50,00 €/.test(h) && /5,00 € l'unité/.test(h));
  check('D. compositions : « 9 sachets composés de 1 Caramel et 1 Vanille » puis « 1 sachet composé de 2 Pistache »',
    h.indexOf('9 sachets composés de 1 Caramel et 1 Vanille') > 0 && h.indexOf('1 sachet composé de 2 Pistache') > h.indexOf('9 sachets'));
  check('D. JAMAIS « incomplet » pour un sachet de 2', !/incomplet/.test(h));
  ctx.ouverts.add(G0.cle);
  const ho = M.drawCoffretGroupe(G0);
  check('D. déplié : 10 cartes sachet repliées, numérotées « Sachet 10/10 »', (ho.match(/Sachet \d+\/10/g) || []).length === 10 && /Sachet 10\/10/.test(ho) && !/<RC|<OC/.test(ho) && /Toucher pour modifier/.test(ho));
  ctx.ouverts.clear(); delete lignes[4].repli;
  const Gb = M.cmdGroupesEdition(lignes)[0];
  check('D. un sachet ouvert en modification force le groupe déplié', Gb?.kind === 'groupe' && /<OS4>/.test(M.drawCoffretGroupe(Gb)));
  // Un coffret et un sachet que la famille seule ne distinguerait pas ne sont JAMAIS fondus
  const memeCle = M.cmdGrouperCoffrets([sac({ A:2 }), cof({ A:2 }), sac({ A:2 }), cof({ A:2 })], () => 'X', () => 'Y');
  check('D. même famille et même composition, types différents : 2 groupes distincts', memeCle.length === 2 && memeCle.every(g => g.kind === 'groupe' && g.idx.length === 2) && memeCle[0].type !== memeCle[1].type);
  check('D. sachet vide fraîchement ajouté : jamais résumé', M.cmdCoffretFamilleEdition(sac({})) === null);
}

// ── E. Carte repliée d'un sachet ──
{
  const { M } = nouveau([]);
  const h1 = M.drawSachetRepliee(sac({ Caramel:1 }), 2);
  check('E. 1 macaron : ✓, prix 2,50 €, aucun avertissement', /Sachet 1 macaron </.test(h1) && /2,50 €/.test(h1) && /✓/.test(h1) && !/⚠/.test(h1));
  const h2 = M.drawSachetRepliee(sac({ Caramel:1, 'Fraise<b>':1 }), 0);
  check('E. 2 macarons : ✓, parfums listés et échappés', /Sachet 2 macarons/.test(h2) && /✓/.test(h2) && /Fraise&lt;b&gt;×1/.test(h2) && !/<b>/.test(h2));
  check('E. 4 macarons : signalé (maximum 3)', /⚠ 4 macarons, maximum 3/.test(M.drawSachetRepliee(sac({ A:4 }), 0)));
  check('E. toucher la carte la déplie ; « retirer » ne la déplie pas', /onclick="repliLigne\(5,false\)"/.test(h1.replace('(2,', '(5,')) && /event\.stopPropagation\(\);removeLine\(2\)/.test(h1));
}

// ── F. Devis et factures : une ligne pour les sachets identiques ──
{
  const { M } = nouveau([]);
  const L = [...Array(9)].map(() => sacDoc({ Caramel:2, Vanille:1 })).concat([sacDoc({ Pistache:3 }), sacDoc({ Caramel:2 }), sacDoc({ Caramel:2 })]);
  const h = M.factRowsHtml(L, false);
  check('F. 10 sachets de 3 macarons en UNE ligne, compositions détaillées', /10 sachets de 3 macarons/.test(h) && /9 sachets composés de 2 Caramel et 1 Vanille/.test(h) && /1 sachet composé de 3 Pistache/.test(h));
  check('F. montant du groupe = somme des lignes (10 × 7,50 € = 75 €)', /75,00 €/.test(h));
  check('F. 2 sachets de 2 identiques : une ligne « 2 sachets de 2 macarons composés de 2 Caramel »', /2 sachets de 2 macarons/.test(h) && /composés de 2 Caramel/.test(h));
  check('F. aucune ligne isolée restante', !/data-single/.test(h));
  const mix = M.factGrouperCoffrets([sacDoc({ A:2 }), { type:'coffret', taille:2, parfums:[{ nom:'A', qte:2 }], prixUnitaireApplique:5 }, sacDoc({ A:2 }), { type:'coffret', taille:2, parfums:[{ nom:'A', qte:2 }], prixUnitaireApplique:5 }]);
  check('F. sachets et coffrets au même prix et même composition : jamais fondus', mix.length === 2 && mix.every(g => g.kind === 'groupe' && g.lignes.length === 2 && g.lignes[0].type === g.lignes[1].type));
  const seul = M.factRowsHtml([sacDoc({ A:2 }), sacDoc({ B:1 })], false);
  check('F. sachets tous différents : détaillés comme avant', (seul.match(/data-single="sachet"/g) || []).length === 2);
}

// ── G. Le sachet en saisie : rendu réel de drawSachetLine ──
{
  const src = fn('drawSachetLine');
  check('G. drawSachetLine retrouvée', src.length > 1500);
  const FLAVORS = ['Caramel', 'Vanille'];
  const draw = lignes => new Function('cmdLines','FLAVORS','flavorPickRow','escJs','tarifsDeLigne','tarifsSaisie','sachetPrixPour','euro','esc','cmdSpModeBlock','lineRemiseRow','coffretBandeauJumeaux','_coffretAvant','coffretJumeaux','CMD_DUP_MAX','SACHET_MAX','sachetNbValide',
    src + '\nreturn drawSachetLine;')(lignes, FLAVORS, (n, q) => `<f ${esc(n)}=${q}>`, x => x, () => ({}), () => ({}), n => money2(2.5 * n), euro, esc, () => '', () => '<remise>', () => '<bandeau>', new WeakMap(), () => [], 50, 3, n => n >= 1 && n <= 3);
  const L = [sac({ Caramel:2 }), sac({ Caramel:2 })];
  const h2 = draw(L)(L[0], 0);
  check('G. 2 macarons : compteur VERT ✓ « 2 macarons », pas d\'avertissement', /color:#2e7d32;font-size:1\.1rem">2 macarons ✓/.test(h2) && !/dépasse|maximum 3, retire/.test(h2));
  check('G. 2 macarons : plus d\'affichage « 2/3 » (qui laissait croire qu\'il en manquait un)', !/2\/3/.test(h2));
  const h1 = draw([sac({ Vanille:1 })])(sac({ Vanille:1 }), 0);
  check('G. 1 macaron : VERT ✓, prix 2,50 €', /1 macaron ✓/.test(h1) && /2,50 €/.test(h1));
  const h0 = draw([sac({})])(sac({}), 0);
  check('G. vide : neutre « choisis 1 à 3 macarons », sans ✓', /choisis 1 à 3 macarons/.test(h0) && !/✓/.test(h0));
  const h4 = draw([sac({ Caramel:4 })])(sac({ Caramel:4 }), 0);
  check('G. 4 macarons : rouge « maximum 3, retire 1 macaron »', /color:#b3261e;font-size:1\.1rem">4 — maximum 3, retire 1 macaron !/.test(h4));
  check('G. bouton « ⧉ Dupliquer » des sachets, borné 2..50, même fonction que les coffrets', /⧉ Dupliquer/.test(h2) && /sachets identiques/.test(h2) && /dupliquerCoffret\(0, document\.getElementById\('dupN_0'\)\.value\)/.test(h2) && /min="2" max="50"/.test(h2));
  check('G. « ▴ Replier » seulement avec 2 sachets ou plus', /repliLigne\(0,true\)/.test(h2) && !/repliLigne\(0,true\)/.test(h1));
  check('G. bandeau « appliquer aux sachets identiques » affiché sur la carte', /<bandeau>/.test(h2));
}

// ── H. Enregistrement : 1, 2 ou 3 macarons acceptés ──
{
  const i = APP.indexOf("if(ln.type==='sachet'){\n      // [v1553]");
  const bloc = i > 0 ? APP.slice(i, APP.indexOf('\n    }\n', i)) : '';
  check('H. bloc de validation du sachet retrouvé', bloc.length > 100);
  const refuse = tot => { let msg = null; new Function('ln','toast','SACHET_MAX', bloc.replace(/^if\(ln\.type==='sachet'\)\{/, '') .replace(/return;/g, 'return true;'))({ type:'sachet', parfums:{ A:tot } }, m => { msg = m; }, 3); return msg; };
  check('H. 1, 2 et 3 macarons : AUCUN refus', [1, 2, 3].every(n => refuse(n) === null));
  check('H. 0 et 4 : refusés avec un message clair', /au moins 1 macaron \(1 à 3\)/.test(refuse(0) || '') && /maximum 3 macarons \(4 indiqués\)/.test(refuse(4) || ''));
}

// ── I. Câblage des écrans ──
{
  const dl = fn('drawLines');
  check('I. formulaire : un sachet replié passe par sa carte compacte', /ln\.type==='sachet'\) return ln\.repli \? drawSachetRepliee\(ln,i\) : drawSachetLine\(ln,i\)/.test(dl));
  check('I. formulaire : coffrets inchangés (garde v1510)', /ln\.type==='coffret'\) return ln\.repli \? drawCoffretRepliee\(ln,i\) : drawCoffretLine\(ln,i\)/.test(dl));
  const { M } = nouveau([]);
  const r = M.cmdReplierCoffretsSiNombreux([sac({ A:1 }), cof({ A:4 }), sac({ A:1 }), sac({ A:2 })]);
  check('I. ouverture : 3 sachets ou + → repliés ; 1 coffret seul → non', r.filter(l => l.type === 'sachet').every(l => l.repli) && !r[1].repli);
  check('I. 2 sachets seulement : pas repliés', M.cmdReplierCoffretsSiNombreux([sac({ A:1 }), sac({ A:1 })]).every(l => !l.repli));
  const cv = fn('cmdView');
  check('I. détail : bloc résumé partagé, « N sachets de X macarons », sans emballage chiffré pour un sachet',
    /const estSachet = L\[0\]\.type==='sachet', nm = estSachet \? 'sachet' : 'coffret';/.test(cv) && /\$\{estSachet \? '' : `<div class="sum-box"[^`]*📦 Emballage/.test(cv) && /\$\{estSachet\?'Sachet':'Coffret'\} \$\{k\+1\}\/\$\{n\}/.test(cv));
  check('I. détail : « ✏️ Modifier » ouvre le formulaire sur CE sachet', /cmdForm\(\$\{id\},\{ouvrirLigne:\$\{g\.idx\[k\]\}\}\)/.test(cv));
  check('I. liste : « 10 × Sachet 3 mac. »', /return `Sachet \$\{n\} mac\.`;/.test(APP));
  check('I. rien d\'affichage n\'est enregistré (repli, groupe, photo)', !/repli|_coffretAvant|cmdGroupe/.test(fn('cmdLinesToStored')));
}

// ── J. Version ──
const SW = fs.readFileSync(path.join(__dirname, '..', 'service-worker.js'), 'utf8');
check('J. APP_VERSION >= v1553', (m => !!m && +m[1] >= 1553)(APP.match(/const APP_VERSION = 'v(\d+)';/)));
check('J. cache du service worker incrémenté (>= v583)', (m => !!m && +m[1] >= 583)(SW.match(/const CACHE = 'sm-iphone-v(\d+)'/)));

failures.forEach(f => console.log('  ✗ ' + f));
console.log(`v1553 — ${pass} assertions OK, ${fail} en échec`);
if(fail) process.exit(1);
