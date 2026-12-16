import numpy as np, soundfile as sf, sys, os
from tts import say_ph, feats
SR=24000; HOP=0.01
def fr(a):
    F=feats(a,SR,HOP)
    t=np.array([x[0] for x in F]); r=np.array([x[1] for x in F]); c=np.array([x[2] for x in F])
    v=np.array([x[3] for x in F]); low=np.array([x[5] for x in F])
    return t,r,c,v,low
def onset(r,thr):
    return int(np.argmax(r>thr))
def vowel_on(r,v,c,start,peak):
    # first frame after start that is strongly voiced, loud and vowel-like
    for i in range(start,len(r)):
        if v[i]>0.6 and r[i]>peak-9 and c[i]<3200: return i
    return len(r)
def sustain(seg, target, voiced, rng=np.random.default_rng(1)):
    """extend the steady middle of seg to `target` seconds using overlap-add grains"""
    n=len(seg); core=seg[int(n*0.25):int(n*0.8)]
    if voiced:
        x=core; f=len(x); ac=np.correlate(x,x,'full')[f-1:]; lo,hi=int(SR/400),int(SR/70)
        P=lo+int(np.argmax(ac[lo:hi]))
        L=2*max(1,int(round(0.012*SR/P)))*P
    else:
        P=1; L=int(0.04*SR)
    L=min(L, len(core)//2*2) or 2
    hop=L//2; win=np.hanning(L)
    out_len=int(target*SR); out=np.zeros(out_len+L); 
    pos=0; prev=0
    while pos<out_len:
        maxo=len(core)-L
        if maxo<=0: o=0
        elif voiced: o=(rng.integers(0,max(1,maxo//P)+1)*P) if maxo>=P else 0
        else: o=int(rng.integers(0,maxo+1))
        out[pos:pos+L]+=core[o:o+L]*win
        pos+=hop
    out=out[:out_len]
    # match level to core rms
    out*=np.sqrt((core**2).mean())/(np.sqrt((out[L:-L]**2).mean())+1e-9) if out_len>3*L else 1
    head=seg[:int(n*0.25)]
    xf=int(0.008*SR); res=np.concatenate([head, out])
    return res
def fade(x, fi=0.008, fo=0.05):
    x=x.copy(); a=int(fi*SR); b=int(fo*SR)
    if a: x[:a]*=np.linspace(0,1,a)
    if b and b<len(x): x[-b:]*=np.linspace(1,0,b)**1.5
    return x
def extract(kind, ph, **kw):
    a,_=say_ph(ph)
    t,r,c,v,low=fr(a); peak=r.max(); hs=int(HOP*SR)
    on=onset(r,peak-35)
    if kind=='vowel':
        end=len(r)-1-onset(r[::-1],peak-35)
        return fade(a[max(0,on*hs-240):end*hs+600],0.005,0.06)
    if kind in('unv','stop','vstop','vcont','glide'):
        vo=vowel_on(r,v,c,on+2 if kind in('vcont','glide') else on,peak)
    if kind=='unv':
        # frication ends where voicing starts
        e=on
        while e<len(r) and not (v[e]>0.5 and c[e]<3500): e+=1
        seg=a[on*hs:e*hs]
        return fade(sustain(seg, kw.get('dur',0.55), False),0.02,0.12), (on,e)
    if kind=='stop':
        e=on
        while e<len(r) and not (v[e]>0.5 and c[e]<3500): e+=1
        e=min(e, on+kw.get('maxf',12))
        return fade(a[max(0,on*hs-120):e*hs+kw.get('tail',0)],0.002,0.03),(on,e)
    if kind=='vstop':
        e=vo+kw.get('vf',5)
        return fade(a[max(0,on*hs-120):e*hs],0.003,0.04),(on,e)
    if kind=='vcont':
        # voiced continuant: from onset to just before vowel onset
        e=vo-1
        seg=a[on*hs:e*hs]
        return fade(sustain(seg, kw.get('dur',0.55), True),0.02,0.12),(on,e)
    if kind=='glide':
        e=on+kw.get('nf',14)
        return fade(a[max(0,on*hs-120):e*hs],0.005,0.06),(on,e)
    if kind=='final_unv':
        # last unvoiced noisy region
        end=len(r)-1-onset(r[::-1],peak-40)
        s=end
        while s>0 and not (v[s]>0.55 and c[s]<3200): s-=1
        seg=a[(s+1)*hs:(end+1)*hs]
        return fade(seg,0.005,0.04),(s+1,end)
    if kind=='final_nasal':
        ok=(low>0.45)&(v>0.6)&(r>peak-30)
        e=len(r)-1
        while e>0 and not ok[e]: e-=1
        s=e
        while s>0 and low[s-1]>0.42 and v[s-1]>0.55: s-=1
        seg=a[(s+1)*hs:(e)*hs]
        return fade(sustain(seg, kw.get('dur',0.55), True),0.03,0.12),(s+1,e)
    if kind=='run':
        cond=kw['cond'](r,c,v,low,peak)
        runs=[];i=0
        while i<len(cond):
            if cond[i]:
                j=i
                while j<len(cond) and cond[j]: j+=1
                if j-i>=2: runs.append((i,j))
                i=j
            else: i+=1
        s0,e0=runs[-1] if kw.get('last') else runs[0]
        seg=a[s0*hs:e0*hs]
        if kw.get('sus'):
            x=sustain(seg, kw.get('dur',0.55), kw.get('voiced',True)); x=fade(x,0.02,0.12)
        else: x=fade(seg,0.005,0.04)
        return x,(s0,e0)
RECIPES = {
 's':('unv','sˈʌn',{}), 'a':('vowel','ˈa',{}), 't':('stop','tˈɒp',{}), 'i':('vowel','ˈɪ',{}),
 'p':('stop','pˈɪɡ',{}), 'n':('final_nasal','sˈʌn',{}),
 'k':('stop','kˈat',{}), 'e':('vowel','ˈɛ',{}), 'h':('unv','hˈat',{'dur':0.22}),
 'r':('run','ɹˈɛd',{'cond':lambda r,c,v,low,p:(low>0.38)&(v>0.5)&(r>p-30),'sus':1}), 'm':('final_nasal','hˈʌm',{}), 'd':('vstop','dˈɒɡ',{}),
 'g':('vstop','ɡˈɒt',{}), 'o':('vowel','ˈɒ',{}), 'u':('vowel','ˈʌ',{}), 'l':('run','lˈɛɡ',{'cond':lambda r,c,v,low,p:(low>0.38)&(v>0.5)&(r>p-30),'sus':1}),
 'f':('unv','fˈan',{}), 'b':('vstop','bˈat',{}),
 'ai':('vowel','ˈA',{}), 'j':('vstop','ʤˈam',{'vf':4}), 'oa':('vowel','ˈQ',{}), 'ie':('vowel','ˈI',{}),
 'ee':('vowel','ˈiː',{}), 'or':('vowel','ˈɔː',{}),
 'z':('run','zˈɪp',{'cond':lambda r,c,v,low,p:(c>4500)&(r>p-30),'sus':1,'voiced':False}), 'w':('glide','wˈɪɡ',{'nf':13}), 'ng':('final_nasal','sˈɪŋ',{}),
 'v':('run','vˈan',{'cond':lambda r,c,v,low,p:(c>4000)&(r>p-36),'sus':1,'voiced':False}), 'oo':('vowel','ˈuː',{}), 'oo2':('vowel','ˈʊ',{}),
 'y':('glide','jˈɛs',{'nf':13}), 'x':('run','fˈɒks',{'cond':lambda r,c,v,low,p:(c>3500)&(v<0.4)&(r>p-32),'last':1}), 'ch':('stop','ʧˈɪp',{'maxf':16}),
 'sh':('unv','ʃˈɪp',{}), 'dh':('run','ðˈɪs',{'cond':lambda r,c,v,low,p:(low>0.5)&(v>0.4)&(r>p-30),'sus':1}), 'th':('unv','θˈɪn',{}),
 'qu':('glide','kwˈɪk',{'nf':18}), 'ou':('vowel','ˈW',{}), 'oi':('vowel','ˈY',{}),
 'ue':('vowel','jˈuː',{}), 'er':('vowel','ˈɜː',{}), 'ar':('vowel','ˈɑː',{}),
}
if __name__=='__main__':
    out=sys.argv[1]; os.makedirs(out,exist_ok=True)
    only=sys.argv[2:] or list(RECIPES)
    for k in only:
        kind,ph,kw=RECIPES[k]
        res=extract(kind,ph,**kw)
        x,info=(res if isinstance(res,tuple) else (res,None))
        x=x/ (np.abs(x).max()+1e-9)*0.89
        sf.write(f'{out}/{k}.wav',x.astype(np.float32),SR)
        from tts import analyze
        print(f'{k:4s} {kind:11s} {ph:7s} seg={info} {analyze(x,SR)}')
