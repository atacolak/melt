"""Monotonic mapping of a guide performance onto a known synthesis.

No audio is copied. Times come from the native 25 ms Kokoro symbol clock.
The acoustic map is an estimate, not a labelled phone transcription.
"""
import numpy as np
from scipy.signal import resample_poly
from scipy.fft import dct

def features(x,rate):
    x=np.asarray(x,float)
    if x.ndim>1:x=x.mean(1)
    x=resample_poly(x,16000,rate)
    if len(x)<1600 or len(x)>16000*65 or not np.isfinite(x).all() or np.max(abs(x))<1e-5:
        raise ValueError('Expected 0.1 to 65 seconds of speech')
    frames=np.lib.stride_tricks.sliding_window_view(np.pad(x,200),400)[::160]
    hz=np.fft.rfftfreq(512,1/16000)
    knots=np.linspace(np.log(770),np.log(7500),36)
    w=np.maximum(0,1-np.abs((np.log(hz[:,None]+700)-knots[None,:])/(knots[1]-knots[0])))
    pow=np.abs(np.fft.rfft(frames*np.hanning(400),512))**2@w
    cep=dct(np.log(np.maximum(pow,1e-7*pow.max())),norm='ortho',axis=1)[:,1:15]
    rms=10*np.log10(np.maximum(1e-12,(frames**2).mean(1)))
    energy=np.clip((rms-np.percentile(rms,90))/24,-1.6,.15)
    return np.c_[np.clip((cep-cep.mean(0))/(cep.std(0)+1e-4),-3,3),4*energy,4*(energy<-.95)]

def warp(source,ref):
    from scipy.spatial.distance import cdist
    m,n=len(source),len(ref)
    if not .45<n/m<2.2:raise ValueError('Reference and synthesis lengths differ too much')
    cost=cdist(source,ref,'sqeuclidean')/source.shape[1]
    cost+=6*np.abs(np.linspace(0,1,m)[:,None]-np.linspace(0,1,n))
    # Anti-diagonals. Penalize long holds and bound departures from the text clock.
    total=np.full((m+1,n+1),np.inf,dtype=np.float32);total[0,0]=0
    back=np.zeros((m+1,n+1),dtype='int8')
    for k in range(2,m+n+1):
        i=np.arange(max(1,k-n),min(k,m)+1);j=k-i
        ok=abs(i/m-j/n)<.25
        i,j=i[ok],j[ok]
        if not len(i):continue
        v=np.stack([total[i-1,j-1],total[i-1,j]+.65,total[i,j-1]+.65])
        total[i,j]=cost[i-1,j-1]+v.min(0);back[i,j]=v.argmin(0)
    i,j=m,n;path=[]
    if not np.isfinite(total[i,j]):raise ValueError('Unable to align')
    while i and j:
        path.append((i-1,j-1));a=back[i,j];i-=int(a!=2);j-=int(a!=1)
    a,b=np.array(path).T
    return np.bincount(a,b)/np.bincount(a),float(total[m,n]/len(path))

def align(source,source_rate,ref,ref_rate,ticks,sym):
    from scipy.ndimage import gaussian_filter1d
    if len(ticks)!=len(sym):raise ValueError('Mismatched token clock')
    route,cost=warp(features(source,source_rate),features(ref,ref_rate))
    edge=np.maximum(0,np.r_[0,np.cumsum(ticks)]*2.5-7.5)
    warped=np.interp(edge,np.arange(len(route)),gaussian_filter1d(route,2.2))
    d=np.asarray(ticks,dtype=float);z=np.diff(warped)/2.5
    # Keep the model's padding and stress markers. Avoid using room tone as a vowel.
    for i,c in enumerate(sym):
        if c in '_ˈˌ':z[i]=d[i]
        elif c in ' .!?,;:':z[i]=np.clip(z[i],max(1,d[i]*.22),max(14,d[i]*3))
        else:z[i]=np.clip(z[i],max(1,d[i]*.45),d[i]*1.8)
    z=np.maximum(1,z)
    rounded=np.diff(np.rint(np.r_[0,z.cumsum()])).astype(int).clip(min=1)
    return rounded,cost
