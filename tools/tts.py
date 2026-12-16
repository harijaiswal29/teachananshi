import espeakng_loader, numpy as np, soundfile as sf
from phonemizer.backend.espeak.wrapper import EspeakWrapper
EspeakWrapper.set_library(espeakng_loader.get_library_path())
EspeakWrapper.set_data_path(espeakng_loader.get_data_path())
from misaki import en, espeak
from kokoro_onnx import Kokoro
import os
D=os.environ.get('KOKORO_DIR', os.path.dirname(os.path.abspath(__file__)))
G=en.G2P(trf=False, british=True, fallback=espeak.EspeakFallback(british=True))
K=Kokoro(D+'/kokoro-v1.0.onnx', D+'/voices-v1.0.bin')
VOICE='bf_emma'
def phon(text): return G(text)[0]
def say_ph(ph, speed=1.0, voice=VOICE):
    a,sr=K.create(ph, voice=voice, speed=speed, lang='en-gb', is_phonemes=True)
    return a,sr
def say(text, speed=1.0, voice=VOICE):
    return say_ph(phon(text), speed, voice)
def analyze(a,sr):
    # frame-level: rms, voiced (autocorr), centroid
    f=int(sr*0.02); out=[]
    for i in range(0,len(a)-f,f):
        x=a[i:i+f]; r=np.sqrt((x**2).mean())
        if r<0.01: out.append('.'); continue
        X=np.abs(np.fft.rfft(x*np.hanning(f))); fr=np.fft.rfftfreq(f,1/sr)
        c=(X*fr).sum()/X.sum()
        ac=np.correlate(x,x,'full')[f-1:]; ac/=ac[0]+1e-9
        lo,hi=int(sr/400),int(sr/80); v=ac[lo:hi].max()>0.5
        out.append('V' if v else ('F' if c>3000 else 'n'))
    return f'{len(a)/sr:.2f}s '+''.join(out)
def feats(a,sr,hop=0.01):
    f=int(sr*0.025); h=int(sr*hop); rows=[]
    for i in range(0,len(a)-f,h):
        x=a[i:i+f]; r=20*np.log10(np.sqrt((x**2).mean())+1e-9)
        X=np.abs(np.fft.rfft(x*np.hanning(f)))+1e-9; fr=np.fft.rfftfreq(f,1/sr)
        c=(X*fr).sum()/X.sum()
        ac=np.correlate(x,x,'full')[f-1:]; ac/=ac[0]+1e-9
        lo,hi=int(sr/400),int(sr/70); j=np.argmax(ac[lo:hi]); v=ac[lo+j]
        lowr=X[fr<400].sum()/X.sum()
        rows.append((i/sr,r,c,v,sr/(lo+j),lowr))
    return rows
def show(a,sr,step=2):
    for t,r,c,v,p,l in feats(a,sr)[::step]:
        print(f'{t:5.2f} {r:6.1f}dB c{c:5.0f} v{v:4.2f} f0{p:4.0f} low{l:4.2f}')
