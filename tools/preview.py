"""Prepara la vista previa privada (artefacto de claude.ai) a partir de la web.
Uso: python3 tools/preview.py CARPETA  -> deja los archivos en CARPETA/preview
Quita lo que el visor no admite: reproductores externos, descarga del CV, copias ligeras y vídeos pesados."""
import os,re,shutil,subprocess,sys
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__)));S=os.path.abspath(sys.argv[1]);O=S+'/preview';C=S+'/films'
subprocess.run(['node',R+'/build.mjs','--local'],check=True)
shutil.rmtree(O,ignore_errors=True);os.makedirs(C,exist_ok=True)
skip={'coprod','signature','files'}
used=set()
pages=[]
for d,ds,fs in os.walk(R+'/_site'):
    if d==R+'/_site': ds[:]=[x for x in ds if x not in skip]
    pages+=[d+'/'+f for f in fs if f.endswith('.html') and f!='404.html']
def ifr(m):
    u=re.search(r'src="([^"]+)"',m[0])[1]
    v=re.search(r'player\.vimeo\.com/video/(\d+)',u)
    l=f'https://vimeo.com/{v[1]}' if v else u.replace('/embed','/')
    return f'<a href="{l}" style="display:grid;place-items:center;height:100%;text-align:center;padding:16px;background:#221d18">{"Vimeo" if v else "Instagram"}<br>(no se ve en la vista previa: abrir)</a>'
for p in pages:
    h=open(p).read();b=os.path.dirname(p)
    h=re.sub(r'<iframe[^>]*></iframe>',ifr,h)
    h=re.sub(r' data-film="https[^"]*" data-kind="embed"','',h)
    h=re.sub(r'\?v=\w+"','"',h)
    h=re.sub(r'<a class="(\w+)" href="[^"]*\.pdf"[^>]* download>([^<]*)</a>',r'<span class="\1">\2 (en la web real)</span>',h)
    h=h.replace('</title>','</title>\n<meta name="claude:search" content="Private preview of a filmmaker and photographer portfolio website: a dark, warm screening room home with moving work, case pages, photography, about and contact.">',1)
    h=re.sub(r' (data-)?srcset="[^"]* 1000w[^"]*"','',h)
    for a in re.findall(r'(?:src|href|poster|data-src|data-film|srcset|data-[vpsk]m?)="([^"]+)"',h):
        for x in re.split(r', |\|',a):
            x=x.split(' ')[0]
            if not re.match(r'(https?:|mailto:|#|data:)',x):
                q=os.path.normpath(b+'/'+x.split('#')[0]);
                if not q.endswith('.html'): used.add(q)
    o=O+p[len(R+'/_site'):];os.makedirs(os.path.dirname(o),exist_ok=True);open(o,'w').write(h)
for q in sorted(used):
    if not os.path.isfile(q): print('MISSING',q);continue
    o=O+q[len(R+'/_site'):];os.makedirs(os.path.dirname(o),exist_ok=True)
    if q.endswith('.mp4') and os.path.getsize(q)>7e6:
        c=C+'/'+os.path.basename(q)
        if not os.path.exists(c): subprocess.run(['ffmpeg','-v','error','-i',q,'-vf','scale=trunc(iw/3)*2:-2','-c:v','libx264','-crf','25','-preset','medium','-c:a','aac','-b:a','128k','-movflags','+faststart',c],check=True)
        q=c
    shutil.copyfile(q,o)
