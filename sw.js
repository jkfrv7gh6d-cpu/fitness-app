// Pulse — mode hors ligne. Garde index.html et l'icône sur le téléphone pour que l'app s'ouvre sans réseau.
// Réseau d'abord (3 s max), copie gardée en secours. Rien d'autre n'est touché : ni Google, ni Drive, ni le relais.
const CACHE='pulse-shell-v1';
const SCOPE=self.registration.scope;                      // ex. https://…github.io/fitness-app/
const INDEX=SCOPE+'index.html';
const ICONE=SCOPE+'apple-touch-icon.png';
const SHELL=[INDEX,ICONE];
const ATTENTE_MAX=3000;                                   // au-delà, on ouvre avec la copie gardée

self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL.map(u=>new Request(u,{cache:'reload'})))).then(()=>self.skipWaiting()));});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});

self.addEventListener('fetch',e=>{
  const req=e.request;
  if(req.method!=='GET')return;
  const adresse=req.url.split('#')[0],nue=adresse.split('?')[0];
  // Uniquement l'app (racine ou index.html) et son icône. Pour tout le reste, pas de respondWith.
  const cle=nue===SCOPE||nue===INDEX?INDEX:nue===ICONE?ICONE:null;
  if(!cle)return;
  const reseau=depuisLeReseau(adresse,cle);
  e.waitUntil(reseau.catch(()=>{}));          // même si la copie a été servie, la requête va au bout et rafraîchit le cache
  e.respondWith(repondre(reseau,cle));
});

// Toujours revalidé auprès du serveur. Le fichier doit être reçu EN ENTIER avant d'être servi et gardé.
async function depuisLeReseau(adresse,cle){
  const r=await fetch(adresse,{cache:'no-cache'});
  if(!r.ok)return r;
  const copie=new Response(await r.blob(),{status:r.status,statusText:r.statusText,headers:r.headers});
  try{await(await caches.open(CACHE)).put(cle,copie.clone());}catch(err){}   // stockage plein : la page est servie quand même
  return copie;
}

async function repondre(reseau,cle){
  const gardee=await caches.match(cle,{cacheName:CACHE,ignoreVary:true});
  if(!gardee)return reseau;                    // rien en réserve : comportement normal du navigateur
  let minuteur;
  const tropLong=new Promise(res=>{minuteur=setTimeout(res,ATTENTE_MAX);});
  try{
    const r=await Promise.race([reseau,tropLong]);
    return r&&r.ok?r:gardee;                   // trop lent, ou erreur du serveur : la copie gardée
  }catch(err){return gardee;}                  // pas de réseau
  finally{clearTimeout(minuteur);}
}
