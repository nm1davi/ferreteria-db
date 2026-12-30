"""
Normaliza los dos catálogos en PDF de FEMA para el importador de "Pedidos a proveedores".

    pip install openpyxl pymupdf
    python normalizar_fema.py CATALOGO.pdf REPUESTOS.pdf --salida CARPETA [--avances CARPETA]

El primer PDF es el de máquinas, herramientas y materiales; el segundo, el de repuestos.
Los precios se copian tal cual, sin IVA ni descuentos; "#N/A", "a Consultar" y en blanco quedan sin precio.

Cómo trabaja:
  1. grilla: arma las tablas de cada página con las líneas dibujadas (celdas_de) y guarda cada página en
     --avances, así si se corta sigue desde donde quedó.
  2. productos: lee las tablas con un producto por renglón (H), con uno por columna (V) y, para los
     importes que quedan sueltos fuera de la grilla, por la posición de las palabras (T).
  3. descripciones: une el título de la tabla, los datos de cada columna, la marca, la presentación y el
     equipo compatible.
  4. repetidos: un código con el mismo precio va una sola vez. Si tiene precios distintos no se elige: van
     los dos, el de repuestos con "-REP" y el de otra página del mismo catálogo con "-ALT".
"""
import argparse
import collections
import json
import re
import tempfile
import unicodedata
from functools import lru_cache
from pathlib import Path

import openpyxl
import pymupdf
from openpyxl.styles import Font

PDFS = {}  # número de catálogo -> PDF abierto
AVANCES = None
# Datos que sólo figuran en el epígrafe de la foto o en el título de la tabla
AGREGADO = {"69380567": "Color Rojo", "69380568": "Color Negro", "69380574": "Color Rojo", "69380575": "Color Negro",
            "69440110": "129 Piezas", "69440118": "46 Piezas", "69380581": "Con ATS Transferencia Automática",
            "69503212": "3.000 Kg - Elevación 3 Metros - 2 Torres", "69503214": "3.000 Kg - Elevación 4,5 Metros - 3 Torres"}


# ---------------------------------------------------------------- 1. grilla
def unir_lineas(segs,tol=1.2):
    segs=sorted(segs); out=[]
    for c,a,b in segs:
        for o in reversed(out[-60:]):
            if abs(o[0]-c)<=tol and a<=o[2]+2.5 and b>=o[1]-2.5:
                o[1]=min(o[1],a); o[2]=max(o[2],b); break
        else: out.append([c,a,b])
    return out
def celdas(p):
    H=[];V=[]
    for g in p.get_drawings():
        for it in g['items']:
            if it[0]=='l': x0,x1=sorted((it[1].x,it[2].x)); y0,y1=sorted((it[1].y,it[2].y)); rs=[(x0,y0,x1,y1)]
            elif it[0]=='re':
                r=it[1]
                if r.width>530 and r.height>300: continue
                rs=[(r.x0,r.y0,r.x1,r.y1)]
                if 's' in g['type'] and r.width>4 and r.height>4 : rs=[(r.x0,r.y0,r.x1,r.y0),(r.x0,r.y1,r.x1,r.y1),(r.x0,r.y0,r.x0,r.y1),(r.x1,r.y0,r.x1,r.y1)]
            else: continue
            for x0,y0,x1,y1 in rs:
                if y1-y0<1.6 and x1-x0>3 and y0>66: H.append(((y0+y1)/2,x0,x1))
                elif x1-x0<1.6 and y1-y0>3: V.append(((x0+x1)/2,y0,y1))
    H=unir_lineas(unir_lineas(H)); V=unir_lineas(unir_lineas(V)); n=len(H)
    # componentes conexas
    P=list(range(n+len(V)))
    def f(i):
        while P[i]!=i: P[i]=P[P[i]]; i=P[i]
        return i
    for i,(y,a,b) in enumerate(H):
        for j,(x,c,d) in enumerate(V):
            if a-2<=x<=b+2 and c-2<=y<=d+2: P[f(i)]=f(n+j)
    G={}
    for i in range(n+len(V)): G.setdefault(f(i),([],[]))[i>=n].append(H[i] if i<n else V[i-n])
    W=p.get_text('words'); T=[]; usadas=set()
    for hs,vs in sorted(G.values(),key=lambda g:(min([h[0] for h in g[0]] or [0]))):
        if len(hs)<2 or len(vs)<2: continue
        ys=[]; 
        for y in sorted(h[0] for h in hs):
            if not ys or y-ys[-1]>2: ys.append(y)
        cel={}
        for a,b in zip(ys,ys[1:]):
            m=(a+b)/2; xs=[]
            for x in sorted(v[0] for v in vs if v[1]-1<=m<=v[2]+1):
                if not xs or x-xs[-1]>2: xs.append(x)
            for x0,x1 in zip(xs,xs[1:]):
                q=(x0+x1)/2; w=(x1-x0)*.3
                cub=[h[0] for h in hs if h[1]<=q and h[2]>=q]
                t=[y for y in cub if y<=a+2]; bo=[y for y in cub if y>=b-2]
                if t and bo: cel[(round(x0,1),round(max(t),1),round(x1,1),round(min(bo),1))]=[]
        ks=sorted(cel,key=lambda c:(c[2]-c[0])*(c[3]-c[1]))
        X0=min(k[0] for k in ks) if ks else 0
        if not ks: continue
        for i,w in enumerate(W):
            if i in usadas: continue
            cx,cy=(w[0]+w[2])/2,(w[1]+w[3])/2
            for c in ks:
                if c[0]<=cx<=c[2] and c[1]<=cy<=c[3]: cel[c].append(w); usadas.add(i); break
        L=[]
        for c in sorted(cel,key=lambda c:(c[1],c[0])):
            ws=sorted(cel[c],key=lambda w:(w[5],w[6],w[7])); ws.sort(key=lambda w:round((w[1]+w[3])/2/3))
            L.append([*c,' '.join(w[4] for w in ws)])
        if any(x[4] for x in L): T.append(L)
    libre=[[round(v,1) for v in w[:4]]+[w[4]] for i,w in enumerate(W) if i not in usadas]
    return T,libre

@lru_cache(maxsize=None)
def leer(n,k):
    """Tablas, palabras sueltas y renglones de texto de una página; queda guardado en la carpeta de avances"""
    archivo=AVANCES/f'{n}_{k:03}.json'
    if archivo.exists(): return json.loads(archivo.read_text('utf-8'))
    pagina=PDFS[n][k-1]; T,libre=celdas(pagina); R=[]
    for b in pagina.get_text('dict')['blocks']:
        for l in b.get('lines',[]):
            s=' '.join(''.join(x['text'] for x in l['spans']).split())
            if s: R.append([round(v,1) for v in l['bbox']]+[round(max(x['size'] for x in l['spans']),1),s])
    D={'t':T,'libre':libre,'lineas':R}; tmp=archivo.with_suffix('.tmp'); tmp.write_text(json.dumps(D,ensure_ascii=False),'utf-8'); tmp.replace(archivo)
    return D
@lru_cache(maxsize=None)
def indice(n,k):
    """Título del marcador del PDF que corresponde a la página"""
    a=[t[1] for t in PDFS[n].get_toc() if t[2]<=k]; return a[-1] if a else ''


# ---------------------------------------------------------------- 2. productos
IMP=re.compile(r'(?<![\d.,])(?:\d{1,3}(?:\.\d{3})+|\d+),\d\d(?!\d)')
SOLO=re.compile(r'[$ ]*(?:'+IMP.pattern+r')?[$ ]*|[$ ]*#N/A.*')
def monto(t): return bool(t.strip(' $')) and bool(SOLO.fullmatch(t)) and not ESIVA.match(t)
ESIVA=re.compile(r'^\$? ?(21,00|10,50?)$')
nrm=lambda s:re.sub(r'[^a-z0-9/$#%]','',unicodedata.normalize('NFD',s.lower()).encode('ascii','ignore').decode())
esH=lambda s:bool(re.match(r'(codigo|cod$|sku$)',nrm(s))) and len(s)<30
CODE=re.compile(r'(?=.*\d)[A-Z0-9][A-Z0-9./+*_\-() ]{2,28}',re.I)
def escod(s): return bool(CODE.fullmatch(s.strip())) and not IMP.fullmatch(s.strip()) and len(s.split())<=3 and not re.fullmatch(r'(?i)[\d.,]+ ?(mm|kg|hp|lts?|litros|metros|cm|volts|w|v|unidades|piezas|un)\.?',s.strip()[-14:] if len(s.strip())<8 or ' ' in s.strip() else '')
def precio(s):
    v=[x for x in IMP.findall(s)]
    if len(v)>1: v=[x for x in v if x not in('21,00','10,50')] or v[:1]
    if v: return float(v[-1].replace('.','').replace(',','.')) , len(v)
    return None,0
def parse(n,k):
    D=leer(n,k); R=[]
    for ti,T in enumerate(D['t']):
        C=[dict(x0=c[0],y0=c[1],x1=c[2],y1=c[3],t=re.sub(r'^(\d),(\d)0E\+(\d\d)$',lambda m:f'{m[1]}{m[2]}00E{int(m[3])-3:02}',c[4].strip()),cy=(c[1]+c[3])/2,cx=(c[0]+c[2])/2) for c in T]
        xs=min(c['x0'] for c in C); ymin=min(c['y0'] for c in C)
        if not any(esH(c['t']) for c in C):
            izq=sorted([c for c in C if c['x0']<xs+3],key=lambda c:c['y0'])
            buenos=[c for c in izq if escod(c['t']) and any(IMP.search(d['t']) or '#N/A' in d['t'] for d in C if d['x0']>c['x0'] and d['y0']-1<=c['cy']<=d['y1']+1)]
            if buenos:
                if izq[0] is not buenos[0] and izq[0]['t'] and not escod(izq[0]['t']) and len(izq[0]['t'])<20 and any(nrm(d['t']).startswith('precio') for d in C if d['y0']<=izq[0]['cy']<=d['y1']): izq[0]['t']='Código'
                else:
                    f1=[d for d in C if d['y0']-1<=buenos[0]['cy']<=d['y1']+1]; y1=min(ymin,buenos[0]['y0'])
                    for d in f1:
                        ws=[w for w in D['libre'] if d['x0']-3<=(w[0]+w[2])/2<=d['x1']+3 and y1-26<=(w[1]+w[3])/2<=y1+1]
                        t=' '.join(w[4] for w in sorted(ws,key=lambda w:(round(w[1]/4),w[0])))
                        if d['x0']<xs+3: t='Código'
                        elif IMP.search(d['t']) and d['t'] not in('21,00','10,50'): t='Precio'
                        C.append(dict(x0=d['x0'],x1=d['x1'],y0=y1-12,y1=y1,cx=d['cx'],cy=y1-6,t=t))
        heads=sorted([c for c in C if esH(c['t'])],key=lambda c:(c['y0'],c['x0']))
        done=set()
        for h in heads:
            if id(h) in done: continue
            fila=[c for c in C if c['y0']-1<=h['cy']<=c['y1']+1 and c is not h and c['x0']>h['x0']]
            pr=[c for c in fila if nrm(c['t']).startswith('precio')]
            cods=[c for c in fila if escod(c['t']) and not esH(c['t'])]
            abajo=[g for g in heads if g is not h and g['y0']>h['y1']-1 and abs(g['x0']-h['x0'])<40]
            fin=min([g['y0'] for g in abajo] or [1e9])
            if pr or not cods:
                # horizontal
                col=sorted([c for c in C if c['x0']-1<=h['cx']<=c['x1']+1 and h['y1']-1<=c['y0']<fin],key=lambda c:c['y0'])
                prim=next((c['y0'] for c in col if escod(c['t']) and c['x1']-c['x0']<(h['x1']-h['x0'])*2.2),None)
                if prim is None: continue
                y0h=h['y0']; cab=[c for c in C if y0h-1<=c['cy']<prim and c['t'] and c is not h]
                arriba=[c for c in C if y0h-26<=c['y0']<y0h-1 and c['y1']<=y0h+1 and c['t'] and c['x1']-c['x0']>90 and not IMP.search(c['t']) and c['x0']<=h['x1']]
                tt=' '.join(c['t'] for c in arriba[-1:]); sub=''
                def lab(c): return ' '.join(dict.fromkeys(x['t'] for x in cab if x['x0']-1<=c['cx']<=x['x1']+1 and x['x1']-x['x0']<250))
                for c in col:
                    f=sorted([d for d in C if d['y0']-.5<=c['cy']<=d['y1']+.5 and d is not c and d['x0']>=h['x0']-60],key=lambda d:d['x0'])
                    if c['t'] and (not escod(c['t']) or c['x1']-c['x0']>=(h['x1']-h['x0'])*2.2):
                        if c['x1']-c['x0']>(h['x1']-h['x0'])*1.5 and not IMP.search(c['t']): sub=c['t']
                        elif any(IMP.search(d['t']) for d in f): R.append(dict(n=n,k=k,cod='?'+c['t'],p=precio(' '.join(d['t'] for d in f[-2:]))[0],pares=[(lab(d),d['t']) for d in f],sub=sub,tt=tt,tipo='H?',y=c['y0'],x=c['x0'],ti=ti))
                        continue
                    if not c['t']: 
                        if any(IMP.search(d['t']) and d['t'] not in('21,00','10,50') for d in f): R.append(dict(n=n,k=k,cod='',p=precio(f[-1]['t'])[0],pares=[(lab(d),d['t']) for d in f],sub=sub,tt=tt,tipo='H0',y=c['y0'],x=c['x0'],ti=ti))
                        continue
                    pares=[];p=None;na=False;np=0
                    for d in f:
                        l=lab(d)
                        if monto(d['t']) and ('precio' in nrm(l) or not l or '$' in d['t'] or '#N/A' in d['t']) or ('$' in d['t'] and re.search(r'\$ ?\d[\d.]*,\d\d(?!\d)',d['t']) and 'descrip' not in nrm(l)): 
                            v,z=precio(d['t']); 
                            if v is not None and not (v in(21.0,10.5) and '$' not in d['t'] and not nrm(l).startswith('precio')): p=v; np+=z
                            if 'N/A' in d['t']: na=True
                        elif d['t'] and d['t']!='$': pares.append((l,d['t']))
                    if p in(21.0,10.5): p=None
                    R.append(dict(n=n,k=k,cod=c['t'],p=p,na=na,pares=pares,sub=sub,tt=tt,tipo='H',y=c['y0'],x=c['x0'],ti=ti))
            else:
                # vertical: un producto por columna
                for c in cods:
                    lim=min([g['y0'] for g in heads if g['y0']>h['y1']-1 and abs(g['x0']-h['x0'])<40] or [1e9])
                    colu=sorted([d for d in C if d['x0']-1<=c['cx']<=d['x1']+1 and c['y1']-1<=d['y0']<lim],key=lambda d:d['y0'])
                    pares=[];p=None;na=False
                    for d in colu:
                        izq=sorted([e for e in C if e['y0']-.5<=d['cy']<=e['y1']+.5 and e['x1']<=min(x['x0'] for x in cods)+2 and e['t']],key=lambda e:e['x0'])
                        l=' '.join(e['t'] for e in izq)
                        if d['x0']<=h['x0']+2 and d['x1']>c['x0']:
                            if nrm(d['t']).startswith('precio') and IMP.search(d['t']): p,_=precio(d['t']); break
                            continue
                        if nrm(l).startswith('precio') or ('$' in d['t'] and IMP.search(d['t']) and not ESIVA.match(d['t'])):
                            v,_=precio(d['t']); p=v if v is not None else p; na=na or 'N/A' in d['t']
                            if p is not None or na: break
                        elif d['t']: pares.append((l,d['t']))
                    if p is None and not na and colu:
                        yb=max(d['y1'] for d in colu); yb=min(yb,lim)
                        ws=sorted([w for w in D['libre'] if c['x0']-4<=(w[0]+w[2])/2<=c['x1']+4 and yb-16<=(w[1]+w[3])/2<=yb+24],key=lambda w:w[0])
                        t=' '.join(w[4] for w in ws)
                        if IMP.search(t): p,_=precio(t)
                        elif '#N/A' in t: na=True
                    ar=[e for e in C if h['y0']-26<=e['y0']<h['y0']-1 and e['y1']<=h['y0']+1 and e['t'] and e['x1']-e['x0']>90 and not IMP.search(e['t'])]
                    R.append(dict(n=n,k=k,cod=c['t'],p=p,na=na,pares=pares,sub='',tt=' '.join(e['t'] for e in ar[-1:]),tipo='V',y=c['y0'],x=c['x0'],ti=ti))
    # lo que quedó sin tomar: se busca por posición de las palabras
    if True:
        tom=collections.Counter(r['p'] for r in R if r['p'] is not None)
        val=lambda x:float(x.replace('.','').replace(',','.'))
        cand=[c[4] for t in D['t'] for c in t]+[w[4] for w in D['libre']]
        tod=collections.Counter(val(x) for t in cand for x in IMP.findall(t)); falta=+collections.Counter({a:b-tom[a] for a,b in tod.items() if a>=150})
        if falta:
            W=PDFS[n][k-1].get_text('words'); L=[]
            for w in sorted(W,key=lambda w:(w[1]+w[3])/2):
                y=(w[1]+w[3])/2
                if not L or y-L[-1][0]>3: L.append([y,[]])
                L[-1][1].append(w)
            for i,(y,ws) in enumerate(L):
                for w in ws:
                    if not IMP.fullmatch(w[4]) or falta[val(w[4])]<=0: continue
                    cx=(w[0]+w[2])/2; iz=sorted([v for v in ws if v[2]<=w[0]+1],key=lambda v:v[0])
                    c0=[v for v in iz if escod(v[4]) and len(v[4])>=5 and not IMP.search(v[4])]
                    rec=None
                    if c0 and not any(nrm(v[4]).startswith('precio') for v in iz):
                        d=[v for v in iz if v[0]>c0[0][0]]; rec=(c0[0][4],[('',' '.join(v[4] for v in d if v[4] not in('$','21,00','10,50')))])
                    else:
                        for j in range(i-1,-1,-1):
                            fila=sorted(L[j][1],key=lambda v:v[0]); cd=[v for v in fila if escod(v[4]) and len(v[4])>=5]
                            hd=[v for v in fila if esH(v[4].strip(':'))]
                            mejor=min(cd,key=lambda v:abs((v[0]+v[2])/2-cx),default=None)
                            if hd and mejor and abs((mejor[0]+mejor[2])/2-cx)<45:
                                hx=max([h[0] for h in hd if h[0]<mejor[0]] or [0]); cd=[v for v in cd if v[0]>hx]
                                ls=sorted((v[0]+v[2])/2 for v in cd); q=ls.index((mejor[0]+mejor[2])/2)
                                a=(ls[q-1]+ls[q])/2 if q else None; b=(ls[q]+ls[q+1])/2 if q+1<len(ls) else 600; pp=[]
                                prim=min(v[0] for v in cd)
                                for yy,zz in L[j+1:i]:
                                    zz=sorted(zz,key=lambda v:v[0]); 
                                    if a is None: vv=[v for v in zz if v[0]>=prim-32 and (v[0]+v[2])/2<b]; ll=[v for v in zz if hx-3<=v[0]<prim-32]
                                    else: vv=[v for v in zz if a<(v[0]+v[2])/2<b]; ll=[v for v in zz if hx-3<=v[0]<prim-32]
                                    if vv and ll: pp.append((' '.join(v[4] for v in ll),' '.join(v[4] for v in vv)))
                                rec=(mejor[4],pp); break
                    if rec: falta[val(w[4])]-=1; R.append(dict(n=n,k=k,cod=rec[0],p=val(w[4]),na=False,pares=rec[1],sub='',tt='',tipo='T',y=y,x=w[0],ti=99))
    return R


# ---------------------------------------------------------------- 3. descripciones
MARCAS=[('NORTON','NORTON'),('CARBOFORCE','CARBORUNDUM'),('TEKBON','TEK BOND'),('VANGUARD','VANGUARD'),('(?<!T)RUCCI','RUCCI'),('BOSCH','BOSCH'),('DUCATI','DUCATI'),('DUCA','DUCA'),('STIGA','STIGA'),('ARIENS','ARIENS'),('CASTELGARDEN','CASTELGARDEN'),('ANNOVI','ANNOVI REVERBERI'),('MEGAFLEX','MEGAFLEX'),('WEBER','WEBER'),('MAPEI','MAPEI'),('ISOVER','ISOVER'),('ISOLANT','ISOLANT'),('TUYANGO','TUYANGO'),('NOVOPLACK','NOVOPLACK'),('MOTORESWEG','WEG'),('FEMA','FEMA')]
def L(n,k): return leer(n,k)['lineas']
RUIDO=re.compile(r'(?i)hoja\s*n|pagina n|especificaciones y los|ofertas validas|fema:|los precios no|precio expresado|nuevo ingreso|nuevos? modelos?$|^codigo|^código|castelgarden - castor|husqv\. - mitsub|datos t[eé]cnicos|^incluyen?$|macregg|especiales?$')
def titulo(n,k):
    top=sorted([l for l in L(n,k) if l[1]<84 and l[4]>=13.5 and not RUIDO.search(l[5]) and not escod(l[5]) and not IMP.search(l[5])],key=lambda l:(round(l[1]/5),l[0]))
    fs=collections.OrderedDict()
    for l in top: fs.setdefault(round(l[1]/5),[]).append(l[5])
    t=[' '.join(v).strip(' _-:*') for v in fs.values()]
    return t
def sing(s):
    out=[];seguir=True
    for w in s.split():
        if seguir and w.lower() in('de','para','a','con','y','&','-','del','p/','sin','en'): seguir=False
        if seguir and len(w)>3:
            if re.search(r'(?i)[aeiou](res|les|nes|des)$',w) : w=w[:-2]
            elif re.search(r'(?i)[aeiouáéíóú]s$',w) and w.lower() not in('cortacésped','gas','plus','andamios-','césped'): w=w[:-1]
        out.append(w)
    return ' '.join(out)
def limpio(t):
    t=re.sub(r'\$ ?(21,00|10,50?)?','',t); t=re.sub(r'\s+',' ',t).strip(' -*:;'); return t.replace("''",'"').replace('’’','"').replace('“','"').replace('”','"')
SALTEAR=re.compile(r'^(iva|no?\d*|dibujo|dibujotecnico|precio|sinonimo|sinonomo|codigosku|codigo|\$|iva%|ivaprecio|obsiva|un|embalaje$|volumen|vol|m3|xpallet)$')
NEUTRO=re.compile(r'descrip|product|denomin|nombre|detalle|^tipo|marca|model|mod$|observ|^obs|caracter|medida|material|linea|composicion|norma|^uso|usado|^de$|referencia|^present|dimens|dimen|cabeza$|punta|contiene|pieza|obs|cuerpo|agarre|^color|^conte|^cont|placa$|^cable$|conducto|tamano|potencia|motor|^desc|marcay|^carca|xaja|bulto')
def campo(l,v):
    a=nrm(l); v=limpio(v)
    if not v or v in('-','--','?') or v=='VER' or re.fullmatch(r'21,0 ?0?|10,50?|21,00%?|#N/A',v): return None
    if SALTEAR.match(a) and not (a=='precio' and re.search('HP|KW',v)): return None
    if a.startswith('iva'): return None
    solo=not re.search(r'[A-Za-zÁ-ú"]',v)
    if a.startswith(('para','aplicacion')) and not a.startswith('paracadena'):
        return v if re.match(r'(?i)(para|p/|universal|uso)',v) else ('para '+v if len(v)<60 else v)
    if re.match(r'(unxcaja|ucaja|unx|unxxaja|xcaja|unidadesxpaquete|unidadesxp|cantxcaja)',a) or a in('unidades','unidadesxpaquete'):
        m=re.match(r'\d+',v); return ('@',f"(x {m[0]} unid. por {'paquete' if 'paq' in a or a=='unidades' else 'caja'})") if m else v
    if re.match(r'cantxbolsa',a): return ('@',f'(x {v} unid. por bolsa)') if solo else v
    if 'rollosxcaja' in a: return ('@',f'(x {v} rollos por caja)') if solo else v
    if a.startswith(('cant','piezas','cajasxbulto')) and solo and not re.search('max|/',a): return ('@',f"(x {v} {'cajas por bulto' if 'bulto' in a else 'unid.'})")
    if a=='kg' and solo: return v+' kg'
    if a in('hp','cv') and solo: return v+' '+a.upper()
    if a.startswith('volt') and solo: return v+' V'
    if a=='rpm' and solo: return v+' RPM'
    if a.startswith('linea') and solo: return 'Línea '+v
    if a.startswith('cont') and solo: return v+(' g' if 'gr' in a and 'ml' not in a else '')
    if a.startswith('polos'): return v+' polos'
    if a=='ip': return 'IP'+v if solo else v
    if solo and not (NEUTRO.search(a) and not a.startswith(('potencia','motor'))): 
        l2=limpio(re.sub(r'\([^)]*\)','',l)); l2=' '.join(dict.fromkeys(l2.split()))
        return f'{l2.lower() if len(l2)>4 else l2} {v}' if l2 and len(l2)<32 else v
    if re.match(r'(espesor|largo|ancho|alto|altura|diam|peso|grano|orificio|alzada|cap)',a) and len(v)<26:
        l2=limpio(re.sub(r'\([^)]*\)','',l)).split(' ')[0].lower().rstrip('.'); return v if nrm(v).startswith(nrm(l2)[:4]) else f"{'diám.' if l2.startswith('di') else l2} {v}"
    return v
def dentro(a,b): 
    A=set(re.findall(r'[a-z0-9]{2,}',unicodedata.normalize('NFD',a.lower()).encode('ascii','ignore').decode())); B=nrm(b)
    A-={'de','para','con','la','el','fema','en','los','las','por','mm','uso','lt','linea','sin','cm'}
    return bool(A) and all(x.rstrip('s')[:7] in B for x in A)
def unir(ps):
    out=[];cola=[]
    for p in ps:
        if p is None: continue
        if isinstance(p,tuple): cola.append(p[1]); continue
        if out and (nrm(p)==nrm(out[-1]) or (len(p)>3 and nrm(p) in nrm(' '.join(out)))): continue
        out.append(p)
    return ' - '.join(out),' '.join(dict.fromkeys(cola))
VOC=r'(?:Descripci[oó]n|Descripcíon|Descipcion|Composici[oó]n|Norma|C[oó]digo|/Grano|Precio|IVA|Modelo|Medidas?|Marca|Cabeza|Calibre|Largo|Potencia|Cuerpo|Tipo|Volts|Litro|Cil|Min|Cm|\(m³\)|\(cm\)|\(mm\)|Neto|Bruto|Desc|Detalle|Producto|Para ser Usado en|Ancho|de succión|10 Unidad|Linea|\$|Bola|Compresor(?= \d))'
def sinvoc(t): return re.sub(rf'^(?:{VOC}\s+)+(?=\S)','',t) if not re.fullmatch(rf'(?:{VOC}\s*)+',t) else ''
NOTIT=re.compile(r'(?i)^(funci[oó]n|resiste|herramientas$|accesorios (varios|incl)|operaci|informaci|uso prof|con |no incluye|son para|exista|contenido|\*|importante|la l[ií]nea|nuev|apto|caracter|incluye|disco$|de corte$|ideal|los |las |el |una? |dos placas|tres placas|\d+ (unidad|piezas)|componente|conforme|presentaci|nominal|tama[ñn]o|puerta$|usuarios|referencia|observ|di[aá]metro|motor$|producto|precio|embrague|reductor|peso|cant)')
SOLOVOC=re.compile(r'(?i)^(descripci?[oó]n|norma|precio|iva|modelos?|medidas?|marca|tipo|producto|c[oó]digo|desc|largo|ancho|alto|puerta|tama[ñn]o|en|\(?mm\)?|\(?cm\)?|acceso|color|para|fema|diam\.?|material|composici[oó]n|motor|litros?|\W+|\s)+$')
CON={**dict.fromkeys(range(339,346),'Motor Eléctrico WEG'),**dict.fromkeys(range(281,289),'Maceta'),**dict.fromkeys(range(337,339),'Motor Eléctrico WEG'),
 70:'Caja de Herramientas',87:'Martillo',93:'Destornillador Hexagonal punta Bola',96:'Tablero para Herramientas',97:'Tablero para Herramientas',98:'Tablero para Herramientas',130:'Clavos para clavadora neumática',
 118:'Compresor a Correa',212:'Termotanque Solar',129:'Clavos para clavadora neumática',119:'Compresor',183:'Acustiver P500',335:'Motor a Explosión',368:'Pintura en Aerosol',369:'Pintura en Aerosol',146:'Hormigonera',192:'Tubo Aislante',223:'Bidón para combustible',304:'Cadena para Motosierra',305:'Cadena para Motosierra',331:'Tacho de Basura',371:'Candado',378:'Cierra Puerta'}
FORZADO={(1,k):v for k,v in CON.items()}
FORZADO[1,165]=FORZADO[1,185]=''
def encab(r):
    """título más cercano por encima de la tabla: letra grande, o "Nombre: explicación" en los materiales"""
    if (r['n'],r['k']) in FORZADO and r['k']!=185: return FORZADO[r['n'],r['k']]
    c=[]
    for x0,y0,x1,y1,z,t in L(r['n'],r['k']):
        if not (84<=y0<r['hy']-2) or IMP.search(t) or re.search(r'\d{6,}',t) or not re.search('[A-Za-z]{4}',t) or RUIDO.search(t) or NOTIT.match(t) or SOLOVOC.match(t) or x0>r['x']+280: continue
        m=re.match(r'([A-ZÁÉ][^:]{4,48}): \w',t)
        if m and 180<=r['k']<=185 and r['n']==1: c.append((y1,m[1]))
        elif len(t)<62 and re.match(r'[A-ZÁÉÍÓÚ\d"]',t) and t.rstrip()[-1] not in '.,;:' and (z>=13.5 or (z>=11.5 and r['hy']-y1<20 and len(t)<45)) and not (180<=r['k']<=185 and r['n']==1 and z>13): c.append((y1,t))
    return max(c)[1] if c else ''
CLAVE=re.compile(r'^(descrip|product|nombre|tipo|marca|model|para|motor|potencia|hp|cilindrada|capac|cap|carga|tanque|litros|volumentotal|volt|tension|alimentac|corriente|amper|caudal|presion|presmax|altura|alzada|elevacion|ancho|diametro|diam|medida|material|color|barra|espada|cadena|pieza|cantidad|contiene|combust|arranque|bateria|mandril|peldan|capacidad|largo|mastil|area|energia|watt|consumo|metros|personas|cinta|uso|observ|kilovat|kva|kw|gancho|apertura|rueda)')
def describir(r):
    n,k=r['n'],r['k']; T=titulo(n,k); tp=' '.join(T[:2]) if T else re.sub(r'^\d+-|_',' ',indice(n,k))
    marca=next((m for c,m in MARCAS if re.search(c,re.sub(r'[^A-Z]','',(indice(n,k)+' '+' '.join(T)).upper()))),'')
    if r['tipo'] in('V','T') and len(r['pares'])!=1:
        nom=[];car=[]
        for l,v in r['pares']:
            a=nrm(l); v=limpio(v)
            if not v or len(v)>90 or a.startswith('iva') or v in('-','No','NO'): continue
            if a.startswith(('descrip','producto','nombre')): nom.append(v)
            elif a.startswith(('marca','model','tipo')): nom.append(v)
            elif CLAVE.match(a) and not re.search(r'embal|caja|bruto|neto|aceite|detergen|temper|garant',a) and len(car)<8:
                solo=not re.search(r'[A-Za-z]{2}',v) or len(v)<14 or re.match(r'(?i)si\b|incl',v); l2=limpio(re.sub(r'\([^)]*\)','',l))
                if re.match(r'(?i)si$|incluye$|incluid',v): car.append(l2)
                else: car.append(v if (nrm(l2)[:5] in nrm(v) or a.startswith(('observ','material','color','para')) and len(v)>10) else f'{l2} {v}')
        base,_=unir(nom); tiene=any(nrm(l).startswith(('descrip','producto','nombre')) for l,v in r['pares'])
        h=r['tt'] or r.get('enc','')
        if not tiene: base=' '.join(x for x in (sing(limpio(tp)),base) if x)
        if re.match(r'a |[a-z0-9(]|DC HF',base) and not any(x in nrm(base) for x in ('soldad',)): base=sing(limpio(tp))+' '+base
        if len(car)<1 and r['tipo']=='T': car=[f'{limpio(l)} {limpio(v)}' for l,v in r['pares'][:3] if len(v)<40]
        s=base
        if marca and marca not in('FEMA',) and nrm(marca) not in nrm(s): s+=' '+marca
        elif marca=='FEMA' and 'fema' not in nrm(s) and not any(nrm(m) in nrm(s) for _,m in MARCAS): s+=' FEMA'
        for c in car:
            if len(s)+len(c)>230: break
            s+=' - '+c
        return s
    pes=0; pr2=[]; ref=[]
    if n==1 and re.match('Litros? Cil',r['sub']+r['tt']): r['sub']=r['tt']=''
    for l,v in r['pares']:
        if nrm(l).startswith('peso') and not re.search('[A-Za-z]',v):
            pes+=1
            if pes>1: continue
        a=nrm(l)
        if n==1 and k>=370 and limpio(v) and not limpio(v)[:1].isalpha() and len(pr2)==0 and re.fullmatch(r'[\d.]{3,6}(PH)?',limpio(v)): ref.append('Mod. '+limpio(v)); continue
        if a.startswith(('codigooeste','codigofema')) or 'sku' in a: 
            if limpio(v) and 'oeste' in a: ref.append('Cód. Oeste '+limpio(v))
            continue
        if n==1 and k>=370 and 'descrip' in nrm(l) and pr2: pr2.insert(0,(l,v)); continue
        pr2.append((l,v))
    ps=[campo(l,v) for l,v in pr2]; s,cola=unir(ps); s=sinvoc(s) or s
    if len(r['pares'])>1 and n==2: s=s.replace(' - ',' ',0)
    et=[nrm(l) for l,v in r['pares'] if limpio(v)]
    if n==1: s=re.sub(r'(^|- )(\d+) (Unidades|Unid\.?|Un)(?= -|$)',r'\1(x \2 unid.)',s).replace('- (x','(x')
    conn=any(re.match(r'(descrip|product|denomin|nombre|desc|detalle)',a) for a in et) or (n==2 and not any(re.match(r'(medidas|marca|de|tipo)$',a) for a in et))
    ctx=[]
    if n==1 and not conn and et and et[0]=='' and re.match(r'[A-ZÁÉÍÓÚ][a-záéíóú]{4,} .*[a-záéíóú]{4}',limpio(r['pares'][0][1])): conn=True
    r['tt']=sinvoc(r['tt']); r['sub']=sinvoc(r['sub'])
    h=r['tt'] or r['sub'] or r.get('enc','')
    if (n,k) in FORZADO and FORZADO[n,k]: h=FORZADO[n,k] if k!=129 else 'Grampas para engrapadora neumática, caja por 5.000' if r['y']>500 else 'Clavos para clavadora neumática, caja por 5.000'
    if n==1 and k==4:
        q=' '.join(v for _,v in r['pares']); z=' '.join(l for l,_ in r['pares']).lower()
        return f"{'Disco Flap' if 'grano' in z else 'Disco de Corte' if 'T41' in q or 'T42' in q else 'Disco de Desbaste'} {s} DUCA {cola}".strip()
    if n==1 and h and s:
        p1=nrm(re.split(r'[ ]',sing(limpio(h)))[0]); 
        if (len(p1)>3 and p1[:6] in nrm(s[:60])) or re.match(r'(?i)(hoja )?lija|disco|rueda|kit |juego',s) or (re.match(r'(?i)herramienta rucci|abrasivo|construcci',limpio(h)) and re.match(r'[A-Z]?[a-zA-Z]{4}',s)): h='';conn=True
    if n==1:
        if not conn or ((n,k) in FORZADO and FORZADO[n,k] and h):
            g=limpio(h) or ('' if conn else limpio(re.sub(r'(?i)^(abrasivos?|construcci[oó]n( \d+)?)\s+','',tp)))
            if (n,k) in FORZADO: r['tt']=r['sub']=''
            if re.match('Carro',s): g=''
            if g and not dentro(g,s): ctx.append(sing(g))
            if h and r['sub'] and r['tt'] and not dentro(r['sub'],s+g): ctx.append(limpio(r['sub']))
        elif len(re.findall(r'[A-Za-z]{3,}',s))<3 and h and not SOLOVOC.match(h) and not dentro(h,s): ctx.append(sing(limpio(h)))
    else:
        if not conn:
            g='Filtro' if 193<=k<=208 else sing(limpio(re.sub(r'(?i)^repuestos?:? ?(de )?|- *$','',T[0] if T else tp)));
            if g and not dentro(g,s): ctx.append(g)
        eq=r.get('eq','')
        if eq and not dentro(eq,s):
            clave=[x for x in re.findall(r'[A-Za-z]*\d[\w./-]*',eq)]
            if not (clave and nrm(clave[0]) in nrm(s)): s+=f' - para {eq}'
        elif not eq and conn and T and len(s)<200:
            g=re.sub(r'(?i)^repuestos?:?( del?)? ?|- *$','',T[0]).strip(' -')
            if g and re.match(r'(?i)repuesto',T[0]) and not dentro(sing(g),s) and nrm(g) not in nrm(s) and 'onstrucci' not in g: s+=f' - para {sing(g)}'
    s=' '.join([*ctx,s]) if ctx else s
    if re.search('HONDA|B&S|(?i:kohler|kawasaki)',s) and marca=='FEMA': marca=''
    if n==1 and marca and nrm(marca) not in nrm(s) and not any(nrm(m) in nrm(s) for _,m in MARCAS if m!='FEMA') and not (marca=='FEMA' and not re.search('(?i)fema',' '.join(T))): s+=' '+marca
    if n==1 and (k<=4 or k in(15,16)) and not re.search(r'(?i)disco|rueda|lima',s): s='Disco '+s
    s=' - '.join([s.strip(' -'),*ref])
    s=re.sub(r'^- |(para )para (?=\w)|(Disco de \w+) (?=\2)',lambda m:m[1] or '',s,flags=re.I)
    return re.sub(r'\s+',' ',(s+' '+cola)).strip()
# Palabra con la que se busca el producto, en las tablas que no la dicen
NOMBRE={(1,'Presion'):'Caño',(1,'Manga'):'Caño',(1,'Agua'):'Bomba de',(1,'Sumergible'):'Bomba',(1,'AC'):'Soldadora',(2,'diám.'):'Rueda',(1,'Metal'):'Caja de Herramientas',(2,'P/QDA'):'Batería',(2,'P/QBA'):'Batería',(2,'12'):'Batería',(2,'24'):'Batería',(2,'14"'):'Cuchilla'}
def nombrar(n,s): p=NOMBRE.get((n,s.split(' ')[0])); return f'{p} {s}' if p else s
def repetido(s):
    # 'Patín de Carga & Gancho Patín de Carga 5 Ruedas' -> 'Patín de Carga 5 Ruedas'; 'Herramienta RUCCI Corta Perno' -> 'Corta Perno RUCCI'
    m=re.match(r'Herramienta RUCCI (?:cap )?(?=[A-Z][a-zé]{3})',s)
    if m: s=s[m.end():]; s+='' if 'rucci' in s.lower() else ' RUCCI'
    w=s.split(' - ')[0].split(); q=[nrm(x).rstrip('s') for x in w]
    if q and len(q[0])>4:
        for i in range(len(q)-1,0,-1):
            if q[i]==q[0] and 'robot' not in q[:i]: s=' '.join(s.split()[i:]); break
    s=re.sub(r'(?i)\b(\w{4,} \w{4,}) \1\b',r'\1',s)
    s=re.sub(r'^/ ','',s).replace('LIJAALAGUA','LIJA AL AGUA')
    return re.sub(r'- Observaciones ','- ',s)
def equipo(n,k):
    """equipo compatible: el título del despiece o el segundo renglón del título"""
    for l in L(n,k):
        m=re.match(r'(?i)despiece (?:de(?:l)? )?(.{5,80})',l[5])
        if m: return re.sub(r'(?i)\s*-?\s*c[oó]digo.*|- parte.*','',m[1]).strip(' -:')
    t=[x for x in titulo(n,k)[1:] if re.search(r'(?i)compresor|motor |motosierra|generador|hormigonera|taladro',x)]
    if t: return re.sub(r'(?i)^repuestos de |\s*-?\s*c[oó]digo.*| ?hoja.*','',t[0]).strip(' -:')
    return ''

def productos():
    """Todos los registros de los dos catálogos, con su descripción"""
    A=[r for n in PDFS for k in range(1,len(PDFS[n])+1) for r in parse(n,k)]
    # --- casos sueltos de la lectura
    def H(n,k,cod): return [r for r in A if r['n']==n and r['k']==k and r['cod']==cod]
    conprecio=collections.defaultdict(set)
    for r in A:
        if r['p'] and r['tipo']!='T': conprecio[r['n'],r['k']].add(r['cod'])
    vis=set(); B=[]
    for r in A:
        for l,v in r['pares']:
            if nrm(l)=='codigofema' and escod(v) and r['cod']!=v:
                r['pares']=[(x,y) for x,y in r['pares'] if (x,y)!=(l,v)]+([('Código Oeste',r['cod'])] if not re.match(r'\d{8}',r['cod']) else []); r['cod']=v; break
    valores=collections.defaultdict(set)
    for r in A:
        for l,v in r['pares']: valores[r['n'],r['k']].add(v.strip())
    for r in A:
        c=(r['n'],r['k'],r['cod'])
        if r['tipo'] in('H0','H?') or len(r['cod'])<4 and not r['p'] or re.fullmatch(r'\d+[.,]\d+|\d{8}-1',r['cod']) and not r['p'] or r['cod']=='CODIGO': continue
        if r['p'] is None and not r['pares'] or (r['cod'] in valores[c[:2]] and re.match(r'\d\d-\d{4}$|PT[A-Z]+\d',r['cod'])): continue
        if r['tipo']=='T' and (r['cod'] in conprecio[c[:2]] or (r['p'] or 0)<1000 or c[:2]==(1,147) or c[:2]==(1,69)): continue
        if c[:2]==(1,352) and r['tipo']=='V':
            if c in vis: continue
            vis.add(c)
        B.append(r)
    A=B

    for r in A:
        r['hy']=r['y']
    g=collections.defaultdict(list)
    for r in A: g[r['n'],r['k'],r['ti']].append(r)
    for v in g.values():
        m=min(r['y'] for r in v)
        for r in v: r['hy']=m if r['tipo']!='V' else r['y']
    for r in A:
        r['enc']=encab(r); r['eq']=equipo(r['n'],r['k']) if r['n']==2 else ''
        r['d']=nombrar(r['n'],repetido(describir(r)))
        if r['n']==2 and r['k'] in(20,21,22): r['d']='Aros '+r['d'].replace(' - para Aro','')
        if r['cod'] in AGREGADO and r['n']==1 and AGREGADO[r['cod']] not in r['d']: r['d']+=' - '+AGREGADO[r['cod']]

    # --- 1/69 y 1/147: el precio está suelto debajo de cada producto, en el mismo orden
    def sueltos(k,y0,y1):
        W=PDFS[1][k-1].get_text('words'); return [precio(w[4])[0] for w in sorted(W) if y0<w[1]<y1 and IMP.fullmatch(w[4])]
    for (c,d),p in zip([('69440100','Caja de Herramientas con 61 Herramientas incluidas FEMA'),('69440103','Caja de Herramientas con 58 Herramientas incluidas FEMA')],sueltos(69,318,330)): A.append(dict(n=1,k=69,cod=c,p=p,na=False,d=d,pares=[],tipo='X',ti=98))
    for (c,d),p in zip([('69510063','Sin Motor'),('69510064','Sin Motor'),('69510065','Motor WEG 2 HP - 220 V'),('69510066','Motor WEG 2 HP - 380 V')],sueltos(147,755,767)): A.append(dict(n=1,k=147,cod=c,p=p,na=False,d='Hormigonera FEMA 400 Litros - Capacidad de mezcla 260 Litros - '+d,pares=[],tipo='X',ti=98))
    # --- misma descripción para códigos distintos de una tabla: se agrega el dato que los diferencia
    g=collections.defaultdict(list)
    for r in A: g[r['n'],r['k'],r['d']].append(r)
    for (n,k,d),v in g.items():
        if len({r['cod'] for r in v})<2: continue
        P=[[(l,limpio(x)) for l,x in r['pares']] for r in v]; et=[]
        for l,_ in P[0]:
            a=nrm(l)
            if a in et or re.search(r'^iva|^precio|embal|sinon|^n$|^no\d*$|dibujo|codigo|sku',a): continue
            vs=[dict((nrm(q),x) for q,x in p).get(a) for p in P]
            if all(vs) and len(set(vs))>1 and max(map(len,vs))<90: et.append(a); 
            else: continue
            for r,x in zip(v,vs):
                if nrm(x) in nrm(r['d']): continue
                r['d']+=f" - {x if re.search('[A-Za-z]{3}',x) else limpio(l)+' '+x}"
            if len(et)==2 or len({r['d'] for r in v})==len({r['cod'] for r in v}): break
    return A


# ---------------------------------------------------------------- 4. repetidos y salida
def codigo_valido(c):
    """El importador no acepta espacios en códigos sin números ni códigos con forma de fecha"""
    c=' '.join(c.split()).replace('- ','-')
    if not re.search(r'\d',c) or len(c.split())>3: c=c.replace(' ','-')
    if re.fullmatch(r'\d{1,2}/\d{1,2}/\d{2,4}',c): c=c.replace('/','-')
    return c
def mejor(v):
    """De un código repetido, la descripción que más dice: con tabla propia y con el modelo del equipo"""
    v=[r for r in v if r['p']] or v
    if v[0]['n']==1: return next((r for r in v if r['tipo']!='T'),v[0])
    return max(v,key=lambda r:(len(set(re.findall(r'[A-Za-z]+\d\w*|\d+[A-Za-z]\w*',r['d']))),-r['k']))
def consolidar(A):
    g=collections.OrderedDict()
    for r in A: g.setdefault(codigo_valido(r['cod']),[]).append(r)
    filas=[]; avisos=[]
    for c,v in g.items():
        grupos=collections.OrderedDict()
        for r in v:
            if r['p']: grupos.setdefault((r['n'],r['p']),[]).append(r)
        if not grupos: r=mejor([x for x in v if x['n']==v[0]['n']]); filas.append((c,r['d'],None)); continue
        for i,((n,p),w) in enumerate(grupos.items()):
            if i and any(p==q for _,q in list(grupos)[:i]): continue
            r=mejor(w); d=r['d'][:360].strip(' -')
            if i:
                rep=n==2 and v[0]['n']==1
                avisos.append((c,'catálogo y repuestos' if rep else f'páginas del catálogo {n}',list(grupos))); d+=' (precio del catálogo de repuestos)' if rep else f" (otro precio, pág. {r['k']})"
            filas.append((c if not i else c+('-REP' if n==2 and v[0]['n']==1 else '-ALT'),d,p))
    return filas,avisos
def main():
    global AVANCES
    ap=argparse.ArgumentParser(description=__doc__,formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('catalogo'); ap.add_argument('repuestos'); ap.add_argument('--salida',default='.'); ap.add_argument('--avances')
    args=ap.parse_args()
    PDFS.update({1:pymupdf.open(args.catalogo),2:pymupdf.open(args.repuestos)})
    AVANCES=Path(args.avances or tempfile.mkdtemp()); AVANCES.mkdir(parents=True,exist_ok=True)
    filas,avisos=consolidar(productos())
    libro=openpyxl.Workbook(); hoja=libro.active; hoja.title='FEMA'; hoja.append(['Código','Descripción','Precio de lista'])
    for f in filas: hoja.append(f)
    for celda in hoja[1]: celda.font=Font(bold=True)
    for codigo,_,precio_ in hoja.iter_rows(min_row=2): codigo.number_format,precio_.number_format='@','#,##0.00'
    for columna,ancho in zip('ABC',(22,140,18)): hoja.column_dimensions[columna].width=ancho
    hoja.freeze_panes='A2'; hoja.auto_filter.ref=hoja.dimensions
    salida=Path(args.salida); salida.mkdir(parents=True,exist_ok=True); libro.save(salida/'FEMA_normalizado.xlsx')
    print(len(filas),'filas;',sum(f[2] is None for f in filas),'sin precio;',dict(collections.Counter(a[1] for a in avisos)))


if __name__=='__main__':
    main()
