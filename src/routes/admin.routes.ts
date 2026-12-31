import type { FastifyInstance, FastifyRequest } from 'fastify';
import formbody from '@fastify/formbody';
import { config } from '../config/env.js';
import { metricsSnapshot, recordSecurity } from '../services/metrics/metrics.service.js';
import { reportsSnapshot, allReports } from '../services/reports/reports.service.js';
import {
  SESSION_COOKIE,
  isGeoAllowed,
  geoCountry,
  loginLockState,
  recordLoginFailure,
  clearLoginFailures,
  verifyCredentials,
  createSession,
  getSession,
  destroySession,
  sessionEncoreValide,
} from '../services/admin/auth.service.js';

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
}

const STYLE = `
@font-face{font-family:'Fraunces';src:url('/fonts/fraunces-var.woff2') format('woff2');font-weight:100 900;font-display:swap}
@font-face{font-family:'Archivo';src:url('/fonts/archivo-var.woff2') format('woff2');font-weight:100 900;font-display:swap}
:root{--paper:#fbf7ef;--paper2:#f3ead9;--ink:#17130e;--ink-soft:#574c3e;--mut:#7a6f5e;--line:#e6dcc8;--line-ink:#211b13;--bleu:#1b3a8f;--bleu-ink:#142c6b;--verm:#e0392b;--verm-ink:#b92c20;--ok:#3d7a2e;--warn:#a8690c;--acc:var(--bleu)}
*{box-sizing:border-box}
body{margin:0;font:15px/1.55 'Archivo',ui-sans-serif,system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:var(--paper);color:var(--ink);background-image:radial-gradient(rgba(33,27,19,.045) .6px,transparent .6px);background-size:20px 20px;background-attachment:fixed}
h1,h2,h3{font-family:'Fraunces',Georgia,'Times New Roman',serif;letter-spacing:-.015em;margin:0}
::selection{background:var(--verm);color:#fff}
.tricolore{height:5px;background:linear-gradient(to right,var(--bleu) 0 33.34%,#fff 33.34% 66.67%,var(--verm) 66.67% 100%)}
/* Pleine largeur : le tableau de bord ne sert que sur PC, et le plafond de
   1180 px laissait environ 700 px de vide sur un ecran de 1920. */
.wrap{max-width:none;margin:0;padding:22px 26px 44px}
header.bar{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;margin:6px 0 22px;flex-wrap:wrap;border-bottom:2px solid var(--ink);padding-bottom:14px}
header.bar h1{font-size:26px;font-weight:800;color:var(--ink)}header.bar .sub{color:var(--mut);font-size:13px;margin-top:4px}
header.bar .sub b{color:var(--ink-soft);font-weight:700}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;font:inherit;font-weight:700;font-size:14px;background:var(--ink);color:var(--paper);border:1.5px solid var(--ink);padding:9px 16px;cursor:pointer;transition:transform .1s ease,box-shadow .1s ease,background-color .1s ease}
.btn:hover{background:var(--verm);border-color:var(--verm);transform:translate(-2px,-2px);box-shadow:4px 4px 0 var(--ink)}
.btn.ghost{background:transparent;color:var(--ink)}.btn.ghost:hover{background:transparent;color:var(--ink);border-color:var(--line-ink);box-shadow:3px 3px 0 var(--ink)}
.grid{display:grid;gap:14px}
/* Flex et non grille : en grille auto-fit, la derniere rangee laisse des
   emplacements vides a droite (13 cartes sur 8 colonnes = 8 puis 5). En flex,
   les cartes d'une meme rangee se partagent TOUTE la largeur disponible. */
.cards{display:flex;flex-wrap:wrap}
.cards>.card{flex:1 1 240px}
.two{grid-template-columns:1fr 1fr;align-items:start}
/* Regroupements pour les petits panneaux, afin de ne pas etaler deux lignes de
   contenu sur 1900 px de large. */
.three{grid-template-columns:repeat(3,1fr);align-items:start}
.four{grid-template-columns:repeat(4,1fr);align-items:start}
@media(max-width:1500px){.four{grid-template-columns:1fr 1fr}}
@media(max-width:1200px){.three{grid-template-columns:1fr 1fr}}
@media(max-width:760px){.two,.three,.four{grid-template-columns:1fr}}
.card{background:#fff;border:1.5px solid var(--line-ink);padding:15px 16px}
.card .k{color:var(--mut);font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.06em}
.card .v{font-family:'Fraunces',Georgia,serif;font-size:30px;font-weight:800;margin-top:8px;line-height:1;color:var(--ink)}
.card .v small{font-family:'Archivo',sans-serif;font-size:12px;color:var(--mut);font-weight:600}
.panel{background:#fff;border:1.5px solid var(--line-ink);padding:16px 18px;margin-top:16px}
.panel h2{font-size:17px;font-weight:700;margin:0 0 13px;color:var(--ink);display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.panel h2 .muted{font-family:'Archivo',sans-serif;font-size:12px;font-weight:600;text-transform:none;letter-spacing:0}
/* Les tableaux debordaient l'ecran sur telephone : 414 px de contenu pour 375 px de
   large, mesure. min-width:0 autorise le panneau a se retrecir sous la largeur
   intrinseque de son tableau, et le tableau defile alors DANS son panneau plutot
   que de pousser toute la page. */
.panel{min-width:0}
.panel table{display:block;overflow-x:auto;-webkit-overflow-scrolling:touch}
@media(min-width:700px){.panel table{display:table}}
table{width:100%;border-collapse:collapse;font-size:14px}
th,td{text-align:left;padding:7px 8px;border-bottom:1px solid var(--line)}
th{color:var(--mut);font-weight:700;font-size:11px;text-transform:uppercase;letter-spacing:.05em}
.tag{display:inline-block;padding:2px 9px;border-radius:999px;font-size:12px;font-weight:700;border:1px solid}
/* Le texte des pastilles est assombri : sur son propre fond, --ok donnait 4,40:1 et
   --warn 3,70:1, tous deux sous le seuil AA de 4,5. Les FONDS sont inchanges. */
.s1{background:#f2efe9;color:#6b6053;border-color:#ddd6c9}
.s2{background:color-mix(in srgb,var(--ok) 13%,#fff);color:#2f5f24;border-color:color-mix(in srgb,var(--ok) 40%,#fff)}
.s4{background:color-mix(in srgb,var(--warn) 15%,#fff);color:#7a4b09;border-color:color-mix(in srgb,var(--warn) 42%,#fff)}
.s5{background:color-mix(in srgb,var(--verm) 12%,#fff);color:var(--verm-ink);border-color:color-mix(in srgb,var(--verm) 38%,#fff)}
.feed{max-height:330px;overflow:auto;font-size:13px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace}
.feed div{display:flex;gap:10px;padding:4px 0;border-bottom:1px solid var(--line)}
.feed .r{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--ink)}.feed .m{color:var(--mut)}
.muted{color:var(--mut)}
.bar7{display:flex;align-items:flex-end;gap:7px;height:90px}
/* align-self:stretch est INDISPENSABLE : le conteneur est en align-items:flex-end,
   donc chaque barre se reduisait a la hauteur de son contenu. Or son contenu est un
   <i> en position absolue, qui ne compte pour rien — la barre faisait donc 3px (son
   min-height), et le height:X% du <i> se calculait sur ces 3px. Le graphique etait
   une rangee de tirets plats depuis l'origine. Mesure : 30 barres a 3px pour 90px
   de conteneur. Avec stretch, la barre occupe les 90px et sert de rail au <i>. */
.bar7 .b{flex:1;align-self:stretch;background:var(--paper2);position:relative;min-height:3px;border:1px solid var(--line)}
.bar7 .b i{position:absolute;bottom:0;left:0;right:0;background:var(--bleu)}
.login{min-height:100vh;display:flex;align-items:center;justify-content:center;padding:16px}
.login form{width:100%;max-width:374px;background:#fff;border:1.5px solid var(--ink);box-shadow:11px 11px 0 var(--bleu);padding:30px 28px}
.login h1{margin:0 0 4px;font-size:25px;font-weight:800}.login .sub{margin:0 0 22px;color:var(--mut);font-size:13px}
.login label{display:block;margin-bottom:15px;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:var(--ink-soft)}
.login input{width:100%;margin-top:7px;padding:11px 12px;border:1.5px solid var(--line-ink);background:#fff;color:var(--ink);font:inherit;font-weight:400}
.login input:focus{outline:none;border-color:var(--bleu);box-shadow:0 0 0 3px color-mix(in srgb,var(--bleu) 18%,transparent)}
.login .btn{width:100%;margin-top:8px;padding:13px}
.err{background:color-mix(in srgb,var(--verm) 9%,#fff);border:1.5px solid var(--verm);color:var(--verm-ink);padding:10px 12px;margin-bottom:16px;font-size:13px;font-weight:600}
.center{min-height:100vh;display:flex;align-items:center;justify-content:center;text-align:center;padding:24px}
.center h1{font-size:24px;font-weight:800}`;

function doc(title: string, body: string): string {
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${esc(title)}</title><style>${STYLE}</style></head><body><div class="tricolore"></div>${body}</body></html>`;
}

function loginPage(error?: string): string {
  return doc(
    'Administration — pourlepeuple.fr',
    `<div class="login"><form method="POST" action="/admin/login" autocomplete="off">
<h1>Administration</h1><p class="sub">pourlepeuple.fr · accès réservé</p>
${error ? `<div class="err">${esc(error)}</div>` : ''}
<label>Identifiant<input name="user" required autofocus autocomplete="off"></label>
<label>Mot de passe<input type="password" name="password" required autocomplete="off"></label>
<label>Code 2FA (6 chiffres)<input name="token" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required autocomplete="off"></label>
<button class="btn">Se connecter</button></form></div>`,
  );
}

function restrictedPage(): string {
  return doc(
    'Accès restreint',
    `<div class="center"><div><h1>🔒 Accès restreint</h1><p class="muted">Ce tableau de bord n'est accessible que depuis la France.</p></div></div>`,
  );
}

function unconfiguredPage(): string {
  return doc(
    'Dashboard non configuré',
    `<div class="center"><div><h1>Dashboard non configuré</h1><p class="muted">Lance <code>npm run admin:set</code> puis renseigne les variables dans <code>.env</code>.</p></div></div>`,
  );
}

function dashboardPage(): string {
  const body = `<div class="wrap">
<header class="bar"><div><h1>pourlepeuple.fr — Administration</h1><div class="sub">Tableau de bord temps réel · <span id="uptime">—</span></div></div>
<form method="POST" action="/admin/logout"><button class="btn ghost">Déconnexion</button></form></header>
<div class="grid cards" id="cards"></div>
<div class="panel"><h2>📣 Signalements utilisateurs <span id="rep-meta" class="muted" style="text-transform:none;letter-spacing:0;font-weight:400"></span></h2><div class="feed" id="reports" style="max-height:300px"></div></div>
<div class="panel"><h2>30 derniers jours <span class="muted" style="text-transform:none;letter-spacing:0;font-weight:400">· personnes par jour, barre pâle = aucun traitement</span></h2><div class="bar7" id="bar7"></div><div id="bar7l" style="display:flex;gap:6px;margin-top:6px;font-size:11px"></div></div>
<div class="grid two">
<div class="panel"><h2>Top outils utilisés <span class="muted" style="text-transform:none;letter-spacing:0;font-weight:400">· un échec sur deux n'appelle pas la même décision</span></h2><table id="tools"><thead><tr><th>Outil</th><th>OK</th><th title="4xx hors 429 : fichier invalide, format refusé, trop gros. Rien à corriger de notre côté.">Utilisateur</th><th title="5xx hors 503 : c'est un défaut de notre côté, il appelle un correctif.">Serveur</th><th title="503 : file pleine ou délai dépassé. Question de capacité.">Surcharge</th><th title="429 : refusé par l'anti-abus.">Refusés</th><th title="Échecs enregistrés avant la taxonomie du 23/08, indémêlables après coup.">Avant</th></tr></thead><tbody></tbody></table></div>
<div class="panel"><h2>Activité récente</h2><div class="feed" id="feed"></div></div></div>
<div class="grid three">
<div class="panel"><h2>Sources de trafic</h2><table id="sources"><thead><tr><th>Source</th><th>Pages vues</th></tr></thead><tbody></tbody></table></div>
<div class="panel"><h2>Appareils utilisés</h2><table id="devices"><thead><tr><th>Appareil</th><th>Pages vues</th></tr></thead><tbody></tbody></table></div>
<div class="panel"><h2>Humains vs bots</h2><div id="humans"></div></div></div>
<div class="grid four">
<div class="panel"><h2>❤️ Dons — clics par cause</h2><table id="dons"><thead><tr><th>Cause</th><th>Don</th><th>Infos</th></tr></thead><tbody></tbody></table></div>
<div class="panel"><h2>Pages les plus vues</h2><table id="pages"><thead><tr><th>Page</th><th>Vues</th></tr></thead><tbody></tbody></table></div>
<div class="panel"><h2>Codes HTTP</h2><div id="status"></div></div>
<div class="panel"><h2>🛡️ Sécurité &amp; attaques</h2><div id="sec"></div><div class="feed" id="secfeed" style="margin-top:10px;max-height:210px"></div></div></div>
<div class="panel"><h2>Heures de la journée <span class="muted" style="text-transform:none;letter-spacing:0;font-weight:400">· en UTC, robots compris — l'heure du serveur, pas la tienne</span></h2><div class="bar7" id="hours" style="height:70px"></div><div id="hoursl" style="display:flex;gap:7px;margin-top:6px;font-size:11px"></div></div>
<div class="grid three">
<div class="panel"><h2>Langues demandées <span class="muted" style="text-transform:none;letter-spacing:0;font-weight:400">· déduites du préfixe d'URL</span></h2><table id="locales"><thead><tr><th>Langue</th><th>Pages vues</th></tr></thead><tbody></tbody></table></div>
<div class="panel"><h2>Codes HTTP — humains seuls <span class="muted" style="text-transform:none;letter-spacing:0;font-weight:400">· sans les 404 des scanners</span></h2><div id="statushum"></div></div>
<div class="panel"><h2>Ressources &amp; visiteurs qui reviennent <span class="muted" style="text-transform:none;letter-spacing:0;font-weight:400">· un robot ne charge presque jamais le CSS</span></h2><div id="assets"></div></div></div>
<p class="muted" style="text-align:center;margin-top:20px;font-size:12px">Flux temps réel : <span id="conn">connexion…</span></p></div>
<script src="/admin/dash.js"></script>`;
  return doc('Dashboard — pourlepeuple.fr', body);
}

const DASH_JS = `(function(){
/* ── Signalements : l'historique COMPLET, relu du disque.
   Le flux SSE ne transporte que le cache memoire (borne a 80) : peindre le panneau
   depuis ce flux ferait disparaitre les plus anciens des le 81e signalement, sans que
   personne s'en apercoive. On lit donc /admin/api/reports, et on ne relit que lorsque
   le total change — inutile de retelecharger toutes les deux secondes. */
var repsTotal=-1;
/* Dernier chargement conserve : la bascule voir/masquer les sondes doit pouvoir
   repeindre sans relire le reseau. */
var repsSondes=false,repsDernier=null;
function rapportsPeindre(o){
  if(o)repsDernier=o;o=repsDernier;if(!o)return;
  var rp=document.getElementById('reports');
  var meta=document.getElementById('rep-meta');
  if(!rp)return;
  var tous=(o&&o.items)||[];
  /* Les sondes d'audit sont ecartees par defaut : sinon les appels directs a l'API
     cachent les vrais messages. */
  var reels=[],nSondes=0,i;
  for(i=0;i<tous.length;i++){if(tous[i].sonde)nSondes++;else reels.push(tous[i]);}
  var items=repsSondes?tous:reels;
  rp.innerHTML='';
  var sp=function(n){return n>1?'s':'';};
  meta.textContent='· '+reels.length+' réel'+sp(reels.length)
    +(nSondes?(' · '+nSondes+' entrée'+sp(nSondes)+' de test écartée'+sp(nSondes)):'')
    +(o.tronque?(' · '+tous.length+' lus sur '+o.total+' au total'):'');
  var tg=document.getElementById('rep-tgl');
  if(!tg){tg=document.createElement('button');tg.id='rep-tgl';tg.type='button';
    tg.style.cssText='margin-inline-start:8px;font:inherit;font-size:11px;padding:2px 9px;border:1px solid var(--line-ink);border-radius:999px;background:transparent;color:var(--mut);cursor:pointer';
    tg.addEventListener('click',function(){repsSondes=!repsSondes;rapportsPeindre(null);});
    meta.parentNode.insertBefore(tg,meta.nextSibling);}
  tg.style.display=nSondes?'':'none';
  tg.textContent=repsSondes?'masquer les tests':'voir les tests';
  if(!items.length){rp.innerHTML='<div class=muted>Aucun signalement réel pour l\\'instant.</div>';return;}
  items.forEach(function(r){
    var t=new Date(r.t);
    var jj=('0'+t.getDate()).slice(-2)+'/'+('0'+(t.getMonth()+1)).slice(-2)+'/'+t.getFullYear();
    var hh=('0'+t.getHours()).slice(-2)+':'+('0'+t.getMinutes()).slice(-2);
    var row=document.createElement('div');
    if(r.sonde)row.style.opacity='.5';
    var a=document.createElement('span');a.className='m';a.textContent=jj+' '+hh;row.appendChild(a);
    var b=document.createElement('span');b.className='tag s4';b.textContent=r.toolName||r.toolId||'?';row.appendChild(b);
    var c=document.createElement('span');c.className='r';c.textContent=r.message?r.message:'(sans détail)';
    c.title=(r.message||'')+(r.path?'  ['+r.path+']':'');row.appendChild(c);
    /* Le chemin vient d'un POST anonyme sur /api/report : il n'est PAS digne de
       confiance. Sans ce filtre, '//evil.com/x' ressemble a un chemin du site et
       ouvre un domaine tiers depuis la page d'administration. On n'en fait un lien
       que si c'est bien un chemin absolu du site — un seul slash initial. Le texte
       reste affiche dans tous les cas, pour ne rien cacher a l'operateur. */
    if(r.path){var pt=document.createElement(/^\\/(?!\\/)/.test(r.path)?'a':'span');pt.className='m';pt.textContent=r.path;pt.style.marginInlineStart='8px';
      if(pt.tagName==='A'){pt.href=r.path;pt.target='_blank';pt.rel='noopener noreferrer';}
      else{pt.style.textDecoration='line-through';pt.title='Chemin refusé : ne pointe pas vers ce site.';}
      row.appendChild(pt);}
    rp.appendChild(row);
  });
}
function rapportsMaj(total){
  if(total===repsTotal)return;
  repsTotal=total;
  fetch('/admin/api/reports',{credentials:'same-origin'})
    .then(function(r){return r.ok?r.json():null;})
    .then(function(o){if(o)rapportsPeindre(o);})
    .catch(function(){});
}

var nf=new Intl.NumberFormat('fr-FR');function f(n){return nf.format(n||0);}
function el(t,c,x){var e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e;}
function dur(s){s=s||0;var d=Math.floor(s/86400),h=Math.floor(s%86400/3600),m=Math.floor(s%3600/60);return (d?d+'j ':'')+(h?h+'h ':'')+m+'m';}
function sc(st){return st>=500?'s5':st>=400?'s4':'s2';}
function row2(k,v){return '<div style="display:flex;justify-content:space-between;padding:4px 0"><span class=muted>'+k+'</span><b>'+v+'</b></div>';}
function render(d){
document.getElementById('uptime').textContent='en ligne depuis '+dur(d.uptimeSec);
var q=d.queue||{},ml=q.ml||{};var dt=(d.dons&&d.dons.totals)||{don:0,infos:0,heart:0};
var pv=0;for(var k in (d.sources||{}))pv+=d.sources[k];var tOk=d.totals.treatmentsOk||0,tT=d.totals.treatments||0;var taux=tT?Math.round(1000*tOk/tT)/10:null;var cards=[['Traitements (jour)',f(d.today.treatments)],['Personnes (jour)',f(d.today.humans)+'<small> hors robots</small>'],['Adresses vues (jour)',f(d.today.visitors)+'<small> robots compris</small>'],['Pages vues (humains)',f(pv)+'<small> cumul, redirections comprises avant le 22/08</small>'],['Traitements (total)',f(tT)],['Reussite',(taux===null?'<span class=muted>—</span>':taux+'<small> %</small>')+'<small> · '+f(tOk)+' ok</small>'],['Requetes (total)',f(d.totals.requests)],['Erreurs (total)',f(d.totals.errors)+'<small> dont 404 de robots</small>'],['\u2764 Dons (clics)',f(dt.don)+'<small> don · '+f(dt.infos)+' infos</small>'],['File lourde',q.active+'/'+q.max+'<small> · '+q.queued+'</small>'],['File ML',ml.active+'/'+ml.max+'<small> · '+ml.queued+'</small>'],['Memoire',d.system.rssMb+'<small> Mo · tas '+(d.system.heapUsedMb||0)+' Mo</small>'],['Pages suivies',f(d.pagesTracked||0)+'<small> / 1200</small>']];
/* Bandeau rouge si la sauvegarde des statistiques est en panne. Sans lui, une panne
   d'ecriture est invisible : les compteurs memoire restent justes et l'ecran reste vert. */
var ps=d.persistence||{};var pb=document.getElementById('persist');
if(!pb){pb=document.createElement('div');pb.id='persist';pb.style.cssText='display:none;margin:0 0 14px;padding:12px 16px;border-radius:8px;background:#7f1d1d;color:#fff;font-weight:600;line-height:1.45';
var g=document.getElementById('cards');g.parentNode.insertBefore(pb,g);}
pb.style.background='#7f1d1d';
if(ps.gele){pb.style.display='block';pb.textContent='Sauvegarde GELÉE : le fichier de statistiques est illisible ET n a pas pu être mis de côté. Rien n est sauvegardé. Traitez le fichier à la main, puis REDÉMARREZ le service — le gel est en mémoire, supprimer le fichier ne suffit pas.'+(ps.derniereErreur?(' [' + ps.derniereErreur + ']'):'');}
/* Cas distinct, et bien moins grave : le fichier illisible a ete mis de cote, la
   sauvegarde fonctionne. On informe sans crier au rouge. */
else if(ps.fichierCorrompu){pb.style.display='block';pb.style.background='#8a5a00';pb.textContent='Un fichier de statistiques illisible a été mis de côté au démarrage ('+ps.fichierCorrompu+'). Les compteurs sont repartis de zéro, mais la sauvegarde fonctionne normalement.';}
else if(ps.echecs>0){pb.style.display='block';pb.textContent='Sauvegarde en echec : ' + ps.echecs + ' tentative(s) consecutive(s). ' + (ps.derniereErreur||'')+' — les compteurs continuent en memoire mais ne sont plus ecrits sur le disque.';}
else{pb.style.display='none';}
var c=document.getElementById('cards');c.innerHTML='';
cards.forEach(function(x){var k=el('div','card');k.appendChild(el('div','k',x[0]));var v=el('div','v');v.innerHTML=x[1];k.appendChild(v);c.appendChild(k);});
var b=document.getElementById('bar7');b.innerHTML='';var bl=document.getElementById('bar7l');bl.innerHTML='';
/* 30 jours, et l'on trace les PERSONNES plutot que les requetes : les requetes viennent
   surtout de robots, la courbe ne disait donc rien de l'audience. La hauteur suit les
   humains, l'infobulle donne le detail. Un jour a zero traitement est marque. */
var maxH=Math.max.apply(null,d.last7days.map(function(x){return x.humans||0;}).concat([1]));
d.last7days.forEach(function(x){var bar=el('div','b');var i=el('i');i.style.height=Math.max(2,Math.round(100*(x.humans||0)/maxH))+'%';if(!x.treatments)i.style.opacity='0.45';i.title=x.date+' : '+(x.humans||0)+' personnes · '+x.treatments+' traitement(s) · '+x.requests+' requetes · '+x.visitors+' adresses';bar.appendChild(i);b.appendChild(bar);});
/* Une etiquette tous les 5 jours : trente etiquettes se chevauchent. */
d.last7days.forEach(function(x,n){var lab=el('div',null,(n%5===0||n===d.last7days.length-1)?x.date.slice(5):'');lab.style.flex='1';lab.style.textAlign='center';lab.style.color='var(--mut)';bl.appendChild(lab);});
var tb=document.querySelector('#tools tbody');tb.innerHTML='';
if(!d.byTool.length){var tr=el('tr');var td=el('td','muted','Aucun traitement pour l\\'instant.');td.colSpan=7;tr.appendChild(td);tb.appendChild(tr);}
/* Une colonne par nature d'echec. Un zero reste discret : ce qui doit sauter aux yeux,
   c'est la colonne qui NE l'est pas. */
function cell(n,cls){var td=el('td');td.innerHTML=n?('<span class="tag '+cls+'">'+f(n)+'</span>'):'<span class=muted>·</span>';return td;}
d.byTool.forEach(function(t){var tr=el('tr');tr.appendChild(el('td',null,t.tool));tr.appendChild(cell(t.ok,'s2'));tr.appendChild(cell(t.u,'s4'));tr.appendChild(cell(t.s,'s5'));tr.appendChild(cell(t.q,'s4'));tr.appendChild(cell(t.r,'s4'));tr.appendChild(cell(t.ko,'s1'));tb.appendChild(tr);});
var dn=document.querySelector('#dons tbody');dn.innerHTML='';var dons=(d.dons&&d.dons.byCause)||[];
if(!dons.length){var tr0=el('tr');var td0=el('td','muted','Aucun clic pour l\\'instant.');td0.colSpan=3;tr0.appendChild(td0);dn.appendChild(tr0);}
dons.forEach(function(x){var tr=el('tr');tr.appendChild(el('td',null,x.cause==='_'?'♥ cœur (header)':x.cause));tr.appendChild(el('td',null,f(x.don)));tr.appendChild(el('td',null,f(x.infos)));dn.appendChild(tr);});
var pg=document.querySelector('#pages tbody');pg.innerHTML='';var pages=d.topPages||[];
if(!pages.length){var tr1=el('tr');var td1=el('td','muted','—');td1.colSpan=2;tr1.appendChild(td1);pg.appendChild(tr1);}
pages.forEach(function(x){var tr=el('tr');tr.appendChild(el('td',null,x.page));tr.appendChild(el('td',null,f(x.views)));pg.appendChild(tr);});
var SRCL={direct:'Direct',search:'Recherche',social:'Réseaux sociaux',internal:'Site',referral:'Référents'};
var srcOrder=['direct','search','social','referral','internal'];
var srcData=d.sources||{};var sb=document.querySelector('#sources tbody');sb.innerHTML='';var srcRows=srcOrder.filter(function(k){return srcData[k];});
if(!srcRows.length){var trS=el('tr');var tdS=el('td','muted','—');tdS.colSpan=2;trS.appendChild(tdS);sb.appendChild(trS);}
srcRows.sort(function(a,b){return (srcData[b]||0)-(srcData[a]||0);}).forEach(function(k){var tr=el('tr');tr.appendChild(el('td',null,SRCL[k]||k));tr.appendChild(el('td',null,f(srcData[k])));sb.appendChild(tr);});
var DEVL={desktop:'Ordinateur',mobile:'Mobile',tablet:'Tablette'};var devOrder=['desktop','mobile','tablet'];
var devData=d.devices||{};var db=document.querySelector('#devices tbody');db.innerHTML='';var devRows=devOrder.filter(function(k){return devData[k];});
if(!devRows.length){var trD=el('tr');var tdD=el('td','muted','—');tdD.colSpan=2;trD.appendChild(tdD);db.appendChild(trD);}
devRows.sort(function(a,b){return (devData[b]||0)-(devData[a]||0);}).forEach(function(k){var tr=el('tr');tr.appendChild(el('td',null,DEVL[k]||k));tr.appendChild(el('td',null,f(devData[k])));db.appendChild(tr);});
var hm=d.humans||{total:0,bots:0};document.getElementById('humans').innerHTML=row2('Requêtes humaines',f(hm.total))+row2('Requêtes bots',f(hm.bots));
var fd=document.getElementById('feed');fd.innerHTML='';
(d.recent||[]).slice(0,60).forEach(function(r){var t=new Date(r.t);var hh=('0'+t.getHours()).slice(-2)+':'+('0'+t.getMinutes()).slice(-2)+':'+('0'+t.getSeconds()).slice(-2);var row=el('div');row.appendChild(el('span','m',hh));var tg=el('span','tag '+sc(r.status),String(r.status));row.appendChild(tg);row.appendChild(el('span','r',r.method+' '+r.route));row.appendChild(el('span','m',r.ms+'ms'));fd.appendChild(row);});
rapportsMaj((d.reports&&d.reports.total)||0);
var sd=document.getElementById('status');var ks=Object.keys(d.byStatus||{});sd.innerHTML=ks.length?'':'<span class=muted>—</span>';
ks.forEach(function(k){sd.innerHTML+='<div style="display:flex;justify-content:space-between;padding:3px 0"><span class="tag '+sc(+k)+'">'+k+'</span><b>'+f(d.byStatus[k])+'</b></div>';});
var sec=(d.security&&d.security.counts)||{};
var SL={'rate-limit':'Rate-limit (429)','ssrf':'Blocages SSRF (URL interne)','login-fail':'Échecs login admin','login-lock':'Verrous brute-force','geo-block':'Accès admin hors France'};
var secHtml=row2('Erreurs serveur (5xx)',f(d.totals.serverErrors));
Object.keys(SL).forEach(function(k){secHtml+=row2(SL[k],f(sec[k]||0));});
document.getElementById('sec').innerHTML=secHtml;
var sf=document.getElementById('secfeed');sf.innerHTML='';var sr=(d.security&&d.security.recent)||[];
if(!sr.length){sf.innerHTML='<div class=muted>Aucun événement de sécurité.</div>';}
sr.forEach(function(r){var t=new Date(r.t);var hh=('0'+t.getHours()).slice(-2)+':'+('0'+t.getMinutes()).slice(-2)+':'+('0'+t.getSeconds()).slice(-2);var row=el('div');row.appendChild(el('span','m',hh));row.appendChild(el('span','tag s4',(SL[r.type]||r.type)));row.appendChild(el('span','r',r.detail||''));sf.appendChild(row);});
/* ── Quatre mesures collectees depuis la vague 2 et jamais montrees jusqu ici.
   Elles ne coutent AUCUNE collecte nouvelle : le serveur les tient deja a jour
   a chaque requete et les persiste. Seul l ecran leur manquait. */
/* Heures : le compteur est rempli avec getUTCHours(), donc c est l heure du
   SERVEUR. Le reste du tableau de bord affiche l heure locale du navigateur :
   l etiquette doit dire UTC, sans quoi les deux se contredisent en silence. */
var hrs=d.hours||[];var hb=document.getElementById('hours');hb.innerHTML='';
var hlb=document.getElementById('hoursl');hlb.innerHTML='';
var maxHr=Math.max.apply(null,hrs.concat([1]));
hrs.forEach(function(v,i){var bar=el('div','b');var ii=el('i');ii.style.height=Math.max(2,Math.round(100*(v||0)/maxHr))+'%';ii.title=('0'+i).slice(-2)+'h UTC : '+f(v||0)+' requetes';bar.appendChild(ii);hb.appendChild(bar);});
for(var hi=0;hi<24;hi++){var lab=el('div','muted');lab.style.flex='1';lab.style.textAlign='center';lab.textContent=(hi%6===0)?(('0'+hi).slice(-2)+'h'):'';hlb.appendChild(lab);}
/* Langues : cardinalite fixe a six, le prefixe d URL est la seule source. */
var LOCL={fr:'Français',en:'English',es:'Español',ar:'العربية',zh:'中文',tr:'Türkçe'};
var locData=d.locales||{};var lb=document.querySelector('#locales tbody');lb.innerHTML='';
var locRows=Object.keys(locData).filter(function(k){return locData[k];});
if(!locRows.length){var trL=el('tr');var tdL=el('td','muted','—');tdL.colSpan=2;trL.appendChild(tdL);lb.appendChild(trL);}
locRows.sort(function(a,b){return locData[b]-locData[a];}).forEach(function(k){var tr=el('tr');tr.appendChild(el('td',null,LOCL[k]||k));tr.appendChild(el('td',null,f(locData[k])));lb.appendChild(tr);});
/* Statuts humains : le panneau « Codes HTTP » voisin est global, donc noye sous
   les 404 des scanners. Celui-ci exclut les robots — c est lui qui dit si le
   site va bien pour de vrais visiteurs. */
var sh=document.getElementById('statushum');var kh=Object.keys(d.statusHumains||{});
sh.innerHTML=kh.length?'':'<span class=muted>—</span>';
kh.forEach(function(k){sh.innerHTML+='<div style="display:flex;justify-content:space-between;padding:3px 0"><span class="tag '+sc(+k)+'">'+k+'</span><b>'+f(d.statusHumains[k])+'</b></div>';});
/* Ressources : un robot ne demande presque jamais le CSS ni le JS. Un 304 dit le
   visiteur qui revient avec le fichier deja en cache. C est le seul signal de
   fidelite disponible cote serveur, sans cookie ni traqueur. */
var as=d.assets||{};
var neufs=(as.css||0)+(as.js||0);var caches=(as.css304||0)+(as.js304||0);var totA=neufs+caches;
document.getElementById('assets').innerHTML=
  row2('Feuille de style servie',f(as.css||0))
 +row2('Script servi',f(as.js||0))
 +row2('Style deja en cache (304)',f(as.css304||0))
 +row2('Script deja en cache (304)',f(as.js304||0))
 +row2('Part de chargements en cache',totA?Math.round(100*caches/totA)+' %':'—');
}
function connect(){var es=new EventSource('/admin/api/stream');es.onmessage=function(e){try{render(JSON.parse(e.data));document.getElementById('conn').textContent='actif ●';}catch(x){}};es.onerror=function(){document.getElementById('conn').textContent='reconnexion…';};}
connect();})();`;

/** Identifiant de session porté par la requête, après vérification de la signature. */
function sessionIdFromReq(req: FastifyRequest): string | null {
  const raw = (req.cookies as Record<string, string | undefined> | undefined)?.[SESSION_COOKIE];
  if (!raw) return null;
  const un = req.unsignCookie(raw);
  return un.valid && un.value ? un.value : null;
}

function sessionFromReq(req: FastifyRequest): { user: string } | null {
  return getSession(sessionIdFromReq(req) ?? undefined);
}

function sameOrigin(req: FastifyRequest): boolean {
  const origin = req.headers.origin;
  // Origin non fiable (absent, "null" — fréquent avec Referrer-Policy: no-referrer — ou non
  // parsable) → on ne bloque pas : la vraie protection CSRF est le cookie SameSite=Strict.
  if (!origin || origin === 'null') return true;
  try {
    const originHost = new URL(origin).hostname; // hostname seul (sans port)
    const reqHost = (req.headers.host ?? '').split(':')[0]; // idem, robuste derrière proxy ($host/$http_host)
    if (originHost === reqHost) return true;
    req.log.warn({ origin, host: req.headers.host }, 'admin: origine rejetée (mismatch cross-site)');
    return false;
  } catch {
    return true;
  }
}

export default async function adminRoutes(app: FastifyInstance): Promise<void> {
  await app.register(formbody); // parse les formulaires (login) — encapsulé à /admin

  // Garde commune : non-configuré → 503, hors zone → 403, + en-têtes anti-cache/indexation.
  app.addHook('onRequest', async (req, reply) => {
    reply.header('X-Robots-Tag', 'noindex, nofollow');
    reply.header('Cache-Control', 'no-store');
    if (!config.admin.configured) return reply.code(503).type('text/html').send(unconfiguredPage());
    if (!isGeoAllowed(req.ip)) {
      recordSecurity('geo-block', geoCountry(req.ip) ?? '?');
      return reply.code(403).type('text/html').send(restrictedPage());
    }
    return undefined;
  });

  app.get('/login', (req, reply) => {
    if (sessionFromReq(req)) return reply.redirect('/admin');
    return reply.type('text/html').send(loginPage());
  });

  app.post('/login', async (req, reply) => {
    if (!sameOrigin(req)) return reply.code(403).type('text/html').send(loginPage('Requête rejetée (origine invalide).'));
    const lock = loginLockState(req.ip);
    if (lock.locked) {
      recordSecurity('login-lock', '');
      return reply
        .code(429)
        .type('text/html')
        .send(loginPage(`Trop de tentatives. Réessayez dans ${Math.ceil(lock.retryAfterSec / 60)} min.`));
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const user = String(body.user ?? '').trim();
    const password = String(body.password ?? '');
    const token = String(body.token ?? '').trim();

    if (!(await verifyCredentials(user, password, token))) {
      recordLoginFailure(req.ip);
      recordSecurity('login-fail', user ? `id:${user.slice(0, 24)}` : '');
      return reply.code(401).type('text/html').send(loginPage('Identifiant, mot de passe ou code 2FA invalide.'));
    }
    clearLoginFailures(req.ip);
    const sid = createSession(user);
    reply.setCookie(SESSION_COOKIE, sid, {
      signed: true,
      httpOnly: true,
      sameSite: 'strict',
      secure: req.protocol === 'https',
      path: '/admin',
      maxAge: Math.floor(config.admin.sessionTtlMs / 1000),
    });
    return reply.redirect('/admin');
  });

  app.post('/logout', (req, reply) => {
    const raw = (req.cookies as Record<string, string | undefined> | undefined)?.[SESSION_COOKIE];
    if (raw) {
      const un = req.unsignCookie(raw);
      if (un.valid && un.value) destroySession(un.value);
    }
    reply.clearCookie(SESSION_COOKIE, { path: '/admin' });
    return reply.redirect('/admin/login');
  });

  app.get('/', (req, reply) => {
    if (!sessionFromReq(req)) return reply.redirect('/admin/login');
    return reply.type('text/html').send(dashboardPage());
  });

  // Le JS du dashboard est servi en EXTERNE (et non en <script> inline) : la CSP stricte
  // (script-src 'self', sans 'unsafe-inline') bloque tout script inline → en inline, le dashboard
  // ne s'exécutait pas (écran figé). Sous /admin/dash.js, autorisé par 'self', même garde de session.
  app.get('/dash.js', (req, reply) => {
    if (!sessionFromReq(req)) return reply.code(401).type('application/javascript').send('');
    return reply.type('application/javascript; charset=utf-8').send(DASH_JS);
  });

  // Historique COMPLET des signalements, relu du disque a la demande. Le flux SSE ne
  // porte que les plus recents (cache borne) : cette route sert la vue exhaustive.
  app.get('/api/reports', async (req, reply) => {
    if (!sessionFromReq(req)) return reply.code(401).send({ error: true });
    reply.header('Cache-Control', 'no-store');
    return reply.send(await allReports());
  });

  app.get('/api/snapshot', (req, reply) => {
    if (!sessionFromReq(req)) return reply.code(401).send({ error: true });
    return reply.send({ ...metricsSnapshot(), reports: reportsSnapshot() });
  });

  // SSE : flux temps réel (snapshot toutes les 2 s) tant que la session est valide.
  app.get('/api/stream', (req, reply) => {
    if (!sessionFromReq(req)) {
      reply.code(401).send({ error: true });
      return;
    }
    reply.hijack();
    const raw = reply.raw;
    raw.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    // La session n'était vérifiée qu'à l'OUVERTURE. Une fois le flux établi, il poussait
    // l'état du serveur toutes les deux secondes indéfiniment — y compris après une
    // déconnexion ou l'expiration de la session. Un onglet resté ouvert continuait donc de
    // recevoir les métriques d'un accès qui n'existait plus.
    //
    // On la revérifie à chaque envoi, SANS prolonger son échéance : `getSession` fait glisser
    // le TTL, ce qui reviendrait à ce que le flux se maintienne lui-même en vie pour toujours.
    const idSession = sessionIdFromReq(req);
    let iv: ReturnType<typeof setInterval> | null = null;
    const stop = (): void => {
      if (iv) clearInterval(iv);
      iv = null;
    };
    let ferme = false;
    const fermer = (): void => {
      stop();
      if (!ferme) {
        ferme = true;
        raw.end();
      }
    };
    const push = (): void => {
      if (!sessionEncoreValide(idSession ?? undefined)) {
        fermer();
        return;
      }
      // `write` sur une réponse terminée ne LÈVE pas : Node signale l'erreur par un
      // événement, de façon asynchrone. Ce try/catch ne se déclenche donc quasiment jamais,
      // et la vraie fermeture vient de `req.raw.on('close')`. On le garde par prudence — mais
      // en fermant vraiment, sinon la réponse détournée resterait ouverte sans personne pour
      // la clore.
      try {
        raw.write(`data: ${JSON.stringify({ ...metricsSnapshot(), reports: reportsSnapshot() })}\n\n`);
      } catch {
        fermer();
      }
    };
    push();
    // L'intervalle n'est armé QUE si le premier envoi n'a pas déjà tout fermé. Sans ce test,
    // une session morte entre la garde de route et ce point armait malgré tout un minuteur sur
    // une réponse terminée, qui se serait annulé deux secondes plus tard en rappelant `end()`.
    // Chemin inatteignable aujourd'hui — les deux instructions sont dans la même exécution
    // synchrone — mais l'ordre était faux, et un `await` glissé dans la garde le rendrait vivant.
    if (!ferme) iv = setInterval(push, 2000);
    req.raw.on('close', stop);
    req.raw.on('error', stop);
  });
}
