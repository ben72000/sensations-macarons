'use strict';
// v1535 — Ben, après la v1534 : « Le bouton est toujours inactif ».
//
// LA VRAIE CAUSE : depuis iOS 27, dans une app ouverte depuis l'écran d'accueil, iOS ignore print()
// en silence — page principale comme iframe : pas de feuille d'impression, pas d'erreur, pas
// d'évènement (WebKit bug 327504). Safari en onglet imprime toujours. La v1534 (impression de la
// page principale) ne pouvait donc rien changer pour Ben.
//
// CORRECTIF : dans l'app installée sur iPhone/iPad, plus aucun appel à print(). Le document est
// converti en PDF A4 dès l'ouverture de l'aperçu (docHtmlVersPdfBlob : le navigateur met en page
// dans un cadre caché, on redessine fonds, bordures, images et chaque mot sur un canevas — jamais de
// foreignObject, qui « salit » le canevas sous Safari) ; le toucher sur « Imprimer » remet ce PDF à
// la feuille de partage d'iOS (Imprimer, Fichiers, Mail…), sans attente, dans le geste même.
//
// Vérifié hors de cette suite, dans Chromium sans tête (app complète, mode PDF forcé) : facture de
// 3 commandes → 2 pages, de 14 commandes → 4 pages A4, coupes entre deux rangées, logo, QR, polices,
// couleurs conformes ; PDF partagé sous le nom « Facture F-2026-042.pdf » ; print() jamais appelé ;
// cadre caché retiré. Non vérifiable ici : un vrai iPhone.
const fs = require('fs'), path = require('path');
const { APP } = require('./_extract');
let pass = 0, fail = 0; const failures = [];
function check(l, c){ if(c){ pass++; } else { fail++; failures.push(l); } }
const fn = nom => { const i = APP.indexOf('function ' + nom + '('); if(i < 0) return ''; const j = APP.indexOf('\n}\n', i); return APP.slice(i, j + 3); };
const constLigne = nom => { const i = APP.indexOf('const ' + nom + ' ='); return i < 0 ? '' : APP.slice(i, APP.indexOf('\n', i)); };

// ── A. Quand passer par le PDF ──
const modeSrc = fn('_pvModePdf');
const mode = (nav, standaloneMQ, forcer) => new Function('navigator', 'window', modeSrc + '\nreturn _pvModePdf();')(
  nav, { _pvForcerPdf: forcer, matchMedia: () => ({ matches: !!standaloneMQ }) });
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.0 Mobile/15E148 Safari/604.1';
const IPAD_DESKTOP = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.0 Safari/605.1.15';
check('A. iPhone, app de l\'écran d\'accueil (navigator.standalone) → PDF', mode({ userAgent: IPHONE, standalone: true, maxTouchPoints: 5 }, false) === true);
check('A. iPhone, app installée détectée par display-mode → PDF', mode({ userAgent: IPHONE, maxTouchPoints: 5 }, true) === true);
check('A. iPad (se présente comme un Mac, mais tactile), app installée → PDF', mode({ userAgent: IPAD_DESKTOP, standalone: true, maxTouchPoints: 5 }, false) === true);
check('A. iPhone dans Safari (onglet) → impression normale', mode({ userAgent: IPHONE, standalone: false, maxTouchPoints: 5 }, false) === false);
check('A. Mac (pas tactile), même installé dans le Dock → impression normale', mode({ userAgent: IPAD_DESKTOP, standalone: false, maxTouchPoints: 0 }, true) === false);
check('A. ordinateur / Android → impression normale', mode({ userAgent: 'Mozilla/5.0 (Linux; Android 14) Chrome/130', maxTouchPoints: 5 }, true) === false);
check('A. forçage de diagnostic (_pvForcerPdf)', mode({ userAgent: 'x' }, false, true) === true);
check('A. navigateur qui lève une erreur pendant la détection → impression normale, sans planter', new Function('navigator', 'window', modeSrc + '\nreturn _pvModePdf();')(null, {}) === false);

// ── B. Découpage en pages ──
const dec = new Function(constLigne('PV_A4_W') + '\n' + fn('_pvDecouperPages') + '\nreturn _pvDecouperPages;')();
const A4 = 1122.5, M = 45;
let p = dec(900, [[100, 120]]);
check('B. document court : une seule page, sans marge', p.length === 1 && p[0][0] === 0 && p[0][1] === 900 && p[0][2] === 0);
p = dec(1100, []);
check('B. document qui tient pile sur la page A4 : une page (pas de page blanche)', p.length === 1);
const lignes = []; for(let y = 20; y < 2600; y += 24) lignes.push([y, y + 18]);
p = dec(2600, lignes);
check('B. long document : plusieurs pages qui se suivent sans trou ni recouvrement', p.length >= 3 && p.every((q, i) => i === 0 || q[0] === p[i - 1][1]) && p[p.length - 1][1] === 2600);
check('B. aucune ligne de texte coupée en deux', p.slice(0, -1).every(q => !lignes.some(([a, b]) => a < q[1] - 0.5 && b > q[1] + 0.5)));
check('B. pages suivantes : marge du haut (~12 mm), et chaque page tient sur une A4', p.slice(1).every(q => q[2] === M) && p.every(q => q[1] - q[0] + q[2] <= A4 + 0.5));
p = dec(1500, [[950, 1300]]);
check('B. bloc « à ne pas couper » (pied RIB + QR) reporté entier sur la page suivante', p[0][1] === 950 && p[1][0] === 950);
p = dec(3000, [[100, 2900]]);
check('B. bloc plus haut qu\'une page : coupe franche plutôt qu\'une boucle sans fin', p.length >= 3 && p[0][1] > 900);

// ── C. Mise en forme du document pour le PDF ──
const pour = new Function(fn('_pvHtmlPourPdf') + '\nreturn _pvHtmlPourPdf;')();
const h = pour('<style>@media screen { .page{width:100%} } @media print { .noprint{display:none} }</style><script>window.print()</script><p>x</p>');
check('C. règles « écran » neutralisées, règles « impression » actives (barre .noprint masquée, A4)', /@media not all \{ \.page/.test(h) && /@media all \{ \.noprint/.test(h));
check('C. scripts retirés (aucun print() ni code exécuté dans le cadre caché)', !/script|window\.print/.test(h));
const nom = new Function(fn('_pvNomFichierPdf') + '\nreturn _pvNomFichierPdf;')();
check('C. nom du PDF = titre du document', nom('Facture F-2026-042') === 'Facture F-2026-042.pdf' && nom('Devis D/12: test') === 'Devis D-12- test.pdf' && nom('') === 'Document.pdf');

// ── D. Le toucher sur « Imprimer » : partage immédiat, jamais print() ──
const pp = fn('printPrintView');
const iPdf = pp.indexOf('if(_pvModePdf()){ _pvImprimerViaPdf(); return; }');
check('D. printPrintView : en mode PDF, partage du PDF et sortie AVANT tout print()', iPdf > 0 && iPdf < pp.indexOf('try{ window.print(); return; }') && iPdf < pp.indexOf('frame.contentWindow.focus(); frame.contentWindow.print();'));
const flux = (etat, nav) => {
  const traces = [];
  const f = new Function('navigator', 'swallow', 'document', 'URL', 'setTimeout', 'let _pvPdf;\n' + fn('_pvPdfBandeau') + fn('_pvPartagerPdf') + fn('_pvImprimerViaPdf') + '\nreturn function(e){ _pvPdf = e; _pvImprimerViaPdf(); };')(
    nav, () => {}, { getElementById: () => ({ textContent: '', remove(){} , querySelector: () => null, insertBefore(){}, appendChild(){} }), createElement: () => ({ style: {}, click(){ traces.push('telechargement'); }, remove(){} }), body: { appendChild(){} }, querySelector: () => null },
    { createObjectURL: () => 'blob:x', revokeObjectURL(){} }, () => {});
  f(etat); return traces;
};
const fichier = { name: 'Facture F-1.pdf' };
let partages = [];
const navOk = { canShare: () => true, share: d => { partages.push(d); return Promise.resolve(); } };
flux({ fichier }, navOk);
check('D. PDF prêt : feuille de partage ouverte DANS le toucher (appel synchrone), avec le fichier et son titre', partages.length === 1 && partages[0].files[0] === fichier && partages[0].title === 'Facture F-1');
partages = [];
flux({ fichier: null, erreur: null, promesse: new Promise(() => {}) }, navOk);
check('D. PDF pas encore prêt : pas de partage hors geste (iOS le refuserait), message dans l\'aperçu', partages.length === 0);
const t = flux({ fichier }, { canShare: () => false, share(){ throw new Error('ne doit pas être appelé'); } });
check('D. partage de fichier indisponible : repli par téléchargement du PDF', t.includes('telechargement'));
const partSrc = fn('_pvPartagerPdf');
check('D. aucune attente avant navigator.share (sinon iOS refuse : « NotAllowedError »)', !/await|setTimeout/.test(partSrc.slice(0, partSrc.indexOf('navigator.share('))));
check('D. feuille refermée par Ben (AbortError) : pas de message d\'erreur', /e\.name === 'AbortError'\) return;/.test(partSrc));

// ── E. Cycle de vie dans l'aperçu ──
const op = fn('openPrintView');
check('E. openPrintView prépare le PDF dès l\'ouverture en mode PDF (après l\'écriture de l\'aperçu)', op.indexOf("_pvPdfPreparer(htmlDoc, opts.title||'Document')") > op.indexOf('doc.close()') && /if\(_pvModePdf\(\)\)\{/.test(op));
check('E. hors mode PDF : copie imprimable v1534 inchangée', /\} else \{[\s\S]*_pvBuildPrintHost\(htmlDoc\)/.test(op));
check('E. bouton interne au document : même chemin (printPrintView)', /frame\.contentWindow\.print = function\(\)\{ printPrintView\(\); \}/.test(op));
check('E. fermeture de l\'aperçu : PDF en cours abandonné', /_pvPdf = null;/.test(fn('closePrintView')));
const prep = fn('_pvPdfPreparer');
check('E. un PDF terminé APRÈS la fermeture ne touche pas l\'aperçu suivant', (prep.match(/_pvPdf === etat/g) || []).length >= 2);
check('E. état visible sur le bouton (⏳ PDF… puis 🖨 Imprimer) : les toasts passent sous l\'aperçu', /'⏳ PDF…'/.test(fn('_pvPdfBouton')));

// ── F. Le rendu PDF ──
const rendu = fn('docHtmlVersPdfBlob');
check('F. jamais de foreignObject (Safari salirait le canevas → SecurityError, cause de l\'abandon de htmlToPdfBlob)', !/foreignObject/.test(rendu));
check('F. jamais d\'appel à print() pendant le rendu', !/\.print\(/.test(rendu));
check('F. canevas créés DANS le cadre de rendu (accès aux polices de la facture)', /doc\.createElement\('canvas'\)/.test(rendu));
check('F. polices et images attendues avant le relevé', /doc\.fonts\.ready/.test(rendu) && /im\.decode/.test(rendu));
check('F. cadre de rendu retiré dans tous les cas (finally)', /\} finally \{\s*cadre\.remove\(\);/.test(rendu));
check('F. A4 (210 × 297 mm), une image par page, PDF multi-pages existant réutilisé', /_buildMultiImagePDF\(jpegs, 210, 297, W, H\)/.test(rendu));
check('F. mémoire du canevas rendue après chaque page (iOS)', /cv\.width = cv\.height = 0;/.test(rendu));

// ── G. Livraison ──
check('G. APP_VERSION >= v1535', (m => !!m && +m[1] >= 1535)(APP.match(/const APP_VERSION = 'v(\d+)';/)));
const SW = fs.readFileSync(path.join(__dirname, '..', 'service-worker.js'), 'utf8');
check('G. cache du service worker incrémenté (>= v565)', (m => !!m && +m[1] >= 565)(SW.match(/const CACHE = 'sm-iphone-v(\d+)'/)));

console.log(`v1535 — ${pass} assertions OK, ${fail} en échec`);
if(fail){ failures.forEach(x => console.log('  ✗ ' + x)); process.exit(1); }
