"""Generate BLOBBA's original Studio sound library (48 kHz stereo).
Requires numpy, scipy and ffmpeg. No external recordings or samples.
"""
from pathlib import Path
import math
import subprocess
import tempfile
import wave
import numpy as np
from scipy.signal import butter, sosfilt

RATE = 48000
RNG = np.random.default_rng(20261223)
DEST = Path(__file__).resolve().parents[1] / 'src/assets/audio/studio'
DEST.mkdir(parents=True, exist_ok=True)

def time(seconds):
    return np.arange(round(seconds * RATE)) / RATE

def filter_noise(t, low, high):
    return sosfilt(butter(2, [low, high], btype='bandpass', fs=RATE, output='sos'), RNG.normal(0, 1, len(t)))

def envelope(t, attack, release, decay=0):
    return np.minimum(1, t / attack) * np.minimum(1, (t[-1] - t) / release).clip(0, 1) * np.exp(-decay * t)

def mix_into(mix, sample, at=0, pan=0, level=1):
    i = round(at * RATE)
    n = min(len(sample), len(mix) - i)
    if n > 0:
        l = math.cos((pan + 1) * math.pi / 4)
        r = math.sin((pan + 1) * math.pi / 4)
        mix[i:i+n] += sample[:n,None] * np.array([l,r]) * level

def mallet(mix, hz, at, duration, level=.2, pan=0, glass=.22):
    t = time(duration)
    vibrato = .0018 * np.sin(2*np.pi*6*t)
    phase = 2*np.pi*hz*t + vibrato
    x = np.sin(phase)*np.exp(-5*t)
    x += .24*np.sin(phase*2.002)*np.exp(-15*t)
    x += glass*np.sin(phase*3.014)*np.exp(-27*t)
    x += .07*np.sin(phase*5.01)*np.exp(-36*t)
    x *= envelope(t,.005,.035)
    mix_into(mix,x,at,pan,level)

def pop(mix, start, end, at, duration, level=.16, pan=0):
    t = time(duration)
    f = end + (start-end)*np.exp(-22*t)
    phase = 2*np.pi*np.cumsum(f)/RATE
    x = (np.sin(phase) + .17*np.sin(2*phase))*envelope(t,.003,.025,13)
    mix_into(mix,x,at,pan,level)

def tick(mix, at, duration=.04, level=.10, pan=0):
    t=time(duration)
    x=filter_noise(t,1000,6200)*envelope(t,.0015,.008,48)
    mix_into(mix,x,at,pan,level)

def swipe(mix, at, duration, level=.23, pan=0, bright=1):
    t=time(duration)
    # Layered card-stock rustle; a rise and release, not white-noise static.
    x=filter_noise(t,420,1500)*.8 + filter_noise(t,1600,5400)*bright*.5
    x *= np.sin(np.pi*t/duration)**1.7 * (.78+.22*np.sin(2*np.pi*52*t))
    x *= envelope(t,.009,.014)
    mix_into(mix,x,at,pan,level)
    tick(mix,at+duration*.77,.037,level*.46,pan)

def notes(mix, pitches, times, level=.20, length=.26, glass=.18):
    for i,(pitch,at) in enumerate(zip(pitches,times)):
        mallet(mix,pitch,at,length,level,(-.22 if i%2==0 else .22),glass)

def room(mix, wet=.12):
    dry=mix.copy()
    # Very short asymmetric reflections, including crossfeed for mono playback.
    for ms,g in ((17,.32),(29,.25),(43,.18),(67,.12),(103,.075)):
        i=round(ms*RATE/1000)
        if i<len(mix):
            mix[i:]+=dry[:-i,::-1]*g*wet
    t=time(len(mix)/RATE)
    mix *= np.minimum(1,(t[-1]-t)/.012).clip(0,1)[:,None]

def render(name,duration,peak,design):
    out=np.zeros((round(duration*RATE),2))
    design(out)
    room(out)
    # Peak ceiling and gentle limiter; each cue has its own perceptual hierarchy.
    out=np.tanh(out*1.35)
    out*=peak/max(np.max(np.abs(out)),1e-8)
    out[:16]*=np.linspace(0,1,16)[:,None]
    return np.int16(np.clip(out,-1,1)*32767)

def click(m): pop(m,660,390,0,.085,.20); tick(m,.006,.035,.075)
def back(m): pop(m,440,230,0,.13,.18); swipe(m,.045,.095,.07,0,.6)
def confirm(m): notes(m,[523.25,783.99],[0,.055],.15,.20); pop(m,320,245,.008,.075,.09)
def delete(m): swipe(m,0,.14,.22,-.13,.7); pop(m,294,135,.04,.16,.17)
def start(m):
    swipe(m,0,.18,.17,-.25,.8); pop(m,230,123,.065,.19,.16)
    notes(m,[392,523.25,659.25,783.99],[.06,.125,.19,.26],.18,.32)
    mallet(m,1046.5,.29,.26,.055,.22)
def draw(m):
    swipe(m,0,.18,.32,-.4); swipe(m,.115,.15,.24,.35); pop(m,270,135,.20,.12,.14); tick(m,.20,.038,.12,.12)
def blobben_draw(m):
    swipe(m,0,.24,.24,-.35); swipe(m,.08,.23,.22,.38)
    pop(m,240,120,.225,.15,.17); mallet(m,659.25,.237,.16,.066,.15); tick(m,.23,.046,.09)
def pyramid(m):
    swipe(m,0,.095,.32,-.12); tick(m,.07,.045,.18,.15); pop(m,270,165,.068,.07,.12)
def flip(m): swipe(m,0,.11,.25,-.2); tick(m,.065,.032,.12,.16)
def correct(m):
    tick(m,0,.03,.07); notes(m,[523.25,659.25,783.99],[0,.074,.148],.20,.31)
    mallet(m,1046.5,.20,.36,.065,.28); pop(m,270,165,.155,.13,.12)
def wrong(m):
    pop(m,250,151,0,.16,.18); notes(m,[392,329.63],[.018,.115],.14,.28,.05)
    swipe(m,.07,.115,.045,0,.5)
def success(m):
    notes(m,[392,523.25,659.25,783.99,1046.5],[0,.055,.11,.19,.25],.16,.35)
    pop(m,270,130,.18,.15,.12)
def change(m): notes(m,[392,587.33],[0,.052],.105,.18,.10); pop(m,290,220,.005,.075,.07)
def notice(m): notes(m,[659.25,880],[0,.085],.14,.22,.16)
def fav_on(m): notes(m,[659.25,783.99,1046.5],[0,.042,.087],.12,.22,.22)
def fav_off(m): notes(m,[659.25,440],[0,.055],.10,.19,.09); pop(m,320,220,.04,.095,.07)
def collect(m):
    swipe(m,0,.145,.16,-.16); notes(m,[523.25,783.99,1046.5],[.065,.105,.15],.14,.25)
def remove(m): swipe(m,0,.145,.19,.2); pop(m,360,154,.06,.12,.15)
def finish(m):
    pop(m,235,120,0,.22,.16); notes(m,[392,523.25,659.25,783.99,1046.5],[0,.09,.18,.27,.39],.18,.48)
    for p in (523.25,659.25,783.99): mallet(m,p,.41,.42,.065,0,.12)
def deal(m):
    # The card circle closes at approximately 0.508 s. Fan-out is audible
    # throughout the animation; the final tap closes the ring.
    for i,at in enumerate(np.linspace(.005,.405,12)):
        pan=-.35+.7*i/11
        swipe(m,float(at),.066,.15,pan,.9)
        tick(m,float(at)+.024,.025,.055,pan)
    pop(m,245,135,.433,.064,.13)
    tick(m,.451,.038,.085)

SPECS=[
('ui-click',.15,.22,click),('ui-back',.23,.23,back),('ui-confirm',.32,.27,confirm),
('ui-delete',.25,.26,delete),('game-start',.66,.35,start),
('card-draw',.39,.31,draw),('blobben-card-draw',.43,.34,blobben_draw),
('pyramid-card-reveal',.19,.28,pyramid),('card-flip',.18,.26,flip),
('correct',.62,.35,correct),('wrong',.46,.30,wrong),('success',.69,.35,success),
('player-change',.27,.20,change),('notification',.37,.25,notice),
('favorite-on',.36,.25,fav_on),('favorite-off',.30,.23,fav_off),
('collect-card',.49,.29,collect),('remove-card',.27,.25,remove),
('game-finish',1.04,.38,finish),('blobben-card-deal',.508,.32,deal)
]

def write_wav(path,pcm):
    with wave.open(str(path),'wb') as w:
        w.setnchannels(2);w.setsampwidth(2);w.setframerate(RATE);w.writeframes(pcm.tobytes())

def encode(wav,mp3,bitrate='160k'):
    subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-i',str(wav),'-c:a','libmp3lame','-b:a',bitrate,'-map_metadata','-1',str(mp3)],check=True)

if __name__=='__main__':
    with tempfile.TemporaryDirectory() as tmp:
        tmp=Path(tmp); samples={}
        for name,duration,peak,design in SPECS:
            pcm=render(name,duration,peak,design);samples[name]=pcm
            wav=tmp/(name+'.wav');write_wav(wav,pcm);encode(wav,DEST/(name+'.mp3'))
            print(f'{name:23s} {duration:5.3f}s  peak {20*np.log10(peak):5.1f} dBFS  RMS {20*np.log10(np.sqrt(np.mean((pcm.astype(float)/32768)**2))):5.1f} dBFS')
        # A listening reel in the order users encounter the cues, at full
        # normalized preview gain. Pauses make each effect easy to identify.
        order=['ui-click','ui-back','ui-confirm','favorite-on','favorite-off','ui-delete','game-start','blobben-card-deal','blobben-card-draw','collect-card','remove-card','player-change','pyramid-card-reveal','correct','wrong','game-finish']
        silence=np.zeros((int(.48*RATE),2),dtype=np.int16)
        reel=np.concatenate([np.concatenate((samples[n],silence)) for n in order])
        wav=tmp/'preview.wav';write_wav(wav,reel)
        encode(wav,Path('/tmp/BLOBBA-Sounddesign-Studio-Hoerprobe.mp3'),'192k')
