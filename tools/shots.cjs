// Capturas completas en escritorio y móvil, con un servidor que admite Range (los vídeos lo necesitan).
// Uso: node build.mjs && node tools/shots.cjs CARPETA home,work,work/livo-health,photography,about,contact
const http=require('http'),fs=require('fs'),path=require('path');const {chromium}=require('playwright');
const R=path.join(__dirname,'../_site'),S=process.argv[2];
const T={html:'text/html',css:'text/css',js:'text/javascript',webp:'image/webp',mp4:'video/mp4',svg:'image/svg+xml',woff2:'font/woff2',png:'image/png'};
const srv=http.createServer((q,r)=>{let p=path.join(R,decodeURIComponent(q.url.split('?')[0]));if(p.endsWith('/'))p+='index.html';if(!fs.existsSync(p)){r.writeHead(404);return r.end()}
const n=fs.statSync(p).size,h={'content-type':T[p.split('.').pop()]||'application/octet-stream','accept-ranges':'bytes'};const m=/bytes=(\d+)-(\d*)/.exec(q.headers.range||'');
if(m){const a=+m[1],b=m[2]?+m[2]:n-1;r.writeHead(206,{...h,'content-range':`bytes ${a}-${b}/${n}`,'content-length':b-a+1});fs.createReadStream(p,{start:a,end:b}).pipe(r)}else{r.writeHead(200,{...h,'content-length':n});fs.createReadStream(p).pipe(r)}}).listen(8123);
(async()=>{const b=await chromium.launch();const cs=(process.argv[3]||'').split(',');
await Promise.all([[1440,900,'d'],[390,844,'m']].map(async([w,h,k])=>{const c=await b.newContext({viewport:{width:w,height:h},hasTouch:k=='m',isMobile:k=='m',reducedMotion:'reduce'});await c.route(/instagram|vimeo/,r=>r.abort());
for(const s of cs){const p=await c.newPage();await p.goto('http://localhost:8123/'+(s==='home'?'':s+'/'));await p.evaluate(async()=>{for(let y=0;y<document.body.scrollHeight;y+=700){scrollTo(0,y);await new Promise(r=>setTimeout(r,60))}scrollTo(0,0)});await p.waitForTimeout(500);await p.screenshot({path:`${S}/${s.replace(/\//g,'-')}-${k==='d'?'desktop':'mobile'}.png`,fullPage:true});console.log(k,s,await p.evaluate(()=>document.body.scrollHeight));await p.close()}}));await b.close();process.exit()})();
