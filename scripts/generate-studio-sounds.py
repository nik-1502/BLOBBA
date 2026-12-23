"""BLOBBA Studio II — original tonal UI and game audio, 48 kHz stereo.

Menu and feedback cues use FM/additive physical-model-style instruments.
Actual card actions use carefully edited, remastered card foley from the
existing BLOBBA card recordings, with no shuffle texture in ordinary UI cues.
Requires numpy, scipy and ffmpeg.
"""
from pathlib import Path
import math
import subprocess
import tempfile
import wave
import numpy as np
from scipy.signal import butter, sosfilt

RATE = 48000
DEST = Path(__file__).resolve().parents[1] / 'src/assets/audio/studio'
DEST.mkdir(parents=True, exist_ok=True)

def time(seconds):
    return np.arange(round(seconds * RATE)) / RATE

def smooth(x):
    x = np.clip(x, 0, 1)
    return x*x*(3-2*x)

def env(t, rise, decay, release=.025):
    return smooth(t/rise)*np.exp(-t/decay)*smooth((t[-1]-t)/release)

def add(mix, audio, at=0, pan=0, gain=1):
    i=round(at*RATE)
    n=min(len(audio), len(mix)-i)
    if n <= 0: return
    stereo=np.array([math.cos((pan+1)*math.pi/4), math.sin((pan+1)*math.pi/4)])
    mix[i:i+n]+=audio[:n,None]*stereo*gain

CARD_RECORDINGS = {}

def physical_card(mix, source, start, end, at, duration, level=.2, pan=0):
    # Reuse the authentic, already licensed card recordings from the
    # original BLOBBA project (see ../LICENSE-card-draw.txt). Preserve the
    # paper transient rather than synthesizing generic noise.
    if source not in CARD_RECORDINGS:
        raw = subprocess.check_output(['ffmpeg','-v','error','-i',str(DEST.parent/(source+'.mp3')),
            '-f','f32le','-ac','1','-ar',str(RATE),'-'])
        CARD_RECORDINGS[source] = np.frombuffer(raw, dtype=np.float32).astype(float)
    raw = CARD_RECORDINGS[source][round(start*RATE):round(end*RATE)]
    n=round(duration*RATE)
    x=np.interp(np.linspace(0,len(raw)-1,n),np.arange(len(raw)),raw)
    x=sosfilt(butter(2,[145,7200],btype='bandpass',fs=RATE,output='sos'),x)
    # The strongest isolated contact in the old dealing recording is
    # much louder than the body of the fan. Soft-limit relative to the
    # 99.5th percentile, so the softer detail is audible on phone speakers.
    reference=max(np.percentile(np.abs(x),99.5),1e-8)
    x=np.tanh(x/(reference*1.35))
    t=time(duration)
    x*=smooth(t/.004)*smooth((t[-1]-t)/.014)
    add(mix,x,at,pan,level)

def pitch(midi):
    return 440*2**((midi-69)/12)

def resonator(mix, midi, at, duration, level=.2, pan=0, kind='glass'):
    """Tuned, gently inharmonic ceramic/glass/wood resonators."""
    t=time(duration); f=pitch(midi)
    if kind=='wood':
        base=[(1,1,.075),(2.01,.22,.036),(3.96,.07,.015),(7.13,.025,.009)]
        fm=.095; attack=.003
    elif kind=='silk':
        base=[(1,1,.17),(2,.18,.09),(3,.08,.048),(4.008,.035,.025)]
        fm=.08; attack=.012
    else:
        base=[(1,1,.185),(2.005,.32,.105),(2.76,.19,.075),(4.08,.105,.043),(5.14,.046,.026)]
        fm=.15; attack=.005
    carrier=2*np.pi*f*t
    mod=fm*np.sin(2*carrier)*np.exp(-t/.04)
    x=np.zeros_like(t)
    for ratio,amp,decay in base:
        x+=amp*np.sin(carrier*ratio+mod)*np.exp(-t/decay)
    x*=smooth(t/attack)*smooth((t[-1]-t)/min(.07,duration*.3))
    add(mix,x,at,pan,level)

def bubble(mix, start_hz, end_hz, at, duration, level=.22, pan=0, rise=.006, decay=.075):
    """Liquid, rounded pitch movement; not a broadband swoosh."""
    t=time(duration); f=start_hz+(end_hz-start_hz)*smooth(t/(duration*.84))
    phase=2*np.pi*np.cumsum(f)/RATE
    x=np.sin(phase+.14*np.sin(2*phase)*np.exp(-t/.045))
    x+=.19*np.sin(phase*2.002)*np.exp(-t/.06)
    x+=.035*np.sin(3*phase)*np.exp(-t/.03)
    x*=env(t,rise,decay,min(.055,duration*.25))
    add(mix,x,at,pan,level)

def cushion(mix,hz,at,duration,level=.12,pan=0):
    t=time(duration)
    f=hz*(1+.18*np.exp(-t/.027))
    phase=2*np.pi*np.cumsum(f)/RATE
    x=(np.sin(phase)+.23*np.sin(2*phase))*env(t,.009,.085,.035)
    add(mix,x,at,pan,level)

def glide(mix,start,end,at,duration,level=.17,pan=0):
    """Smooth harmonic light trail with no hiss or noise oscillator."""
    t=time(duration); f=pitch(start)+(pitch(end)-pitch(start))*smooth(t/duration)
    phase=2*np.pi*np.cumsum(f)/RATE
    e=np.sin(np.pi*t/duration)**1.35
    x=(np.sin(phase)+.30*np.sin(phase*2+.2)+.06*np.sin(phase*3))*e
    add(mix,x,at,pan,level)

def chord(m,midi,at,level=.11,duration=.42,kind='silk'):
    for idx,n in enumerate(midi):
        resonator(m,n,at+idx*.008,duration,level,-.28+.56*idx/max(1,len(midi)-1),kind)

def arpeggio(m,midi,at,spacing,level=.18,duration=.27,kind='glass'):
    for i,n in enumerate(midi):
        resonator(m,n,at+i*spacing,duration,level,(-.24 if i%2==0 else .24),kind)

def space(mix, wet=.12):
    dry=mix.copy()
    # Diffuse, short stereo reflections; no cavernous reverberation.
    for i,(ms,g) in enumerate([(12,.26),(23,.19),(37,.17),(49,.14),(67,.10),(89,.075),(121,.04)]):
        n=round(ms*RATE/1000)
        if n<len(mix):
            delayed=dry[:-n,::-1] if i%2==0 else dry[:-n]
            mix[n:]+=sosfilt(butter(1,4200,btype='lowpass',fs=RATE,output='sos'),delayed,axis=0)*g*wet
    t=time(len(mix)/RATE)
    mix*=smooth((t[-1]-t)/.014)[:,None]

# UI: warm, subtle, clearly distinguishable actions.
def click(m):
    resonator(m,74,0,.105,.22,0,'wood')
    cushion(m,235,.002,.10,.13)
def back(m):
    bubble(m,540,315,0,.145,.20,0,.008,.075)
    resonator(m,62,.033,.15,.09,0,'silk')
def confirm(m):
    arpeggio(m,[69,76],0,.055,.19,.24,'glass')
    cushion(m,235,.035,.10,.07)
def delete(m):
    resonator(m,64,0,.12,.17,-.13,'wood')
    bubble(m,340,170,.04,.16,.18,.13,.008,.075)
def favorite_on(m):
    arpeggio(m,[74,78,81],0,.049,.15,.20,'glass')
    resonator(m,86,.115,.22,.075,.22,'glass')
def favorite_off(m):
    resonator(m,76,0,.14,.12,-.16,'silk')
    resonator(m,69,.055,.20,.14,.15,'wood')
def notice(m):
    resonator(m,76,0,.20,.17,-.1,'glass')
    resonator(m,81,.09,.26,.15,.16,'glass')
def player_change(m):
    bubble(m,370,490,0,.10,.15,-.13,.009,.05)
    resonator(m,74,.065,.16,.13,.13,'wood')

# Game cues: genuine card foley for every physical card movement,
# musical gestures only for the game state and special feedback.
def start(m):
    glide(m,47,59,0,.29,.12,-.12)
    cushion(m,174,.10,.23,.15)
    arpeggio(m,[62,69,74,78],.065,.064,.30,.21,'glass')
    chord(m,[62,69,74],.26,.085,.28)
def draw(m):
    physical_card(m,'card-draw',.026,.49,.008,.36,.38,-.16)
def blobben_draw(m):
    physical_card(m,'blobben-card-draw',.176,.473,.015,.33,.41,.13)
    # The drawing animation finishes with the card landing in view.
    physical_card(m,'card-draw',.33,.435,.301,.10,.15,-.08)
def flip(m):
    physical_card(m,'card-draw',.321,.437,.01,.141,.32,.15)
def pyramid(m):
    physical_card(m,'card-draw',.052,.228,.003,.174,.35,-.10)
def collect(m):
    physical_card(m,'card-draw',.32,.437,.015,.13,.20,-.12)
    arpeggio(m,[74,81,86],.12,.053,.16,.15,'glass')
def remove(m):
    physical_card(m,'blobben-card-draw',.206,.444,.006,.21,.30,.14)
    cushion(m,174,.13,.10,.06,-.1)
def correct(m):
    cushion(m,185,.02,.15,.11)
    arpeggio(m,[64,69,73,76],.005,.064,.30,.22,'glass')
    chord(m,[69,73,76],.21,.07,.30)
def wrong(m):
    resonator(m,64,0,.17,.18,-.13,'wood')
    resonator(m,60,.095,.24,.20,.13,'silk')
    cushion(m,130,.09,.18,.12)
def success(m):
    arpeggio(m,[62,69,74,78,81],0,.055,.33,.18,'glass')
    chord(m,[62,69,74,78],.25,.10,.34,'silk')
def finish(m):
    glide(m,45,57,0,.29,.14)
    cushion(m,146,.115,.26,.18)
    arpeggio(m,[62,69,74,78,81,86],.08,.072,.43,.20,'glass')
    chord(m,[62,69,74,78,81],.43,.10,.50,'silk')
def deal(m):
    # The original real fan of cards is aligned with the ring closing
    # at 508 ms, and remastered to remove its overly loud peak near the end.
    physical_card(m,'blobben-card-deal',.015,.508,.003,.492,.40,0)

SPECS=[
('ui-click',.15,.29,click),('ui-back',.23,.29,back),('ui-confirm',.30,.35,confirm),
('ui-delete',.25,.29,delete),('game-start',.66,.47,start),
('card-draw',.39,.42,draw),('blobben-card-draw',.43,.45,blobben_draw),
('pyramid-card-reveal',.19,.36,pyramid),('card-flip',.18,.32,flip),
('correct',.62,.45,correct),('wrong',.46,.39,wrong),('success',.69,.46,success),
('player-change',.27,.30,player_change),('notification',.37,.35,notice),
('favorite-on',.36,.35,favorite_on),('favorite-off',.30,.30,favorite_off),
('collect-card',.49,.40,collect),('remove-card',.27,.32,remove),
('game-finish',1.04,.49,finish),('blobben-card-deal',.508,.43,deal)]

def render(name,duration,peak,design):
    out=np.zeros((round(duration*RATE),2))
    design(out)
    # Clean rumble and extreme high frequencies while retaining the warm
    # fundamental, and preserve the stereo image and transients.
    out=sosfilt(butter(2,95,btype='highpass',fs=RATE,output='sos'),out,axis=0)
    out=sosfilt(butter(2,6800,btype='lowpass',fs=RATE,output='sos'),out,axis=0)
    space(out,.16 if name in ('game-start','game-finish','correct','success') else .025 if name in ('blobben-card-deal','blobben-card-draw','card-draw','card-flip','pyramid-card-reveal','collect-card','remove-card') else .09)
    out=np.tanh(out*1.22)
    out*=peak/max(np.max(np.abs(out)),1e-8)
    out[:16]*=np.linspace(0,1,16)[:,None]
    return np.int16(np.clip(out,-1,1)*32767)

def write_wav(path,pcm):
    with wave.open(str(path),'wb') as w:
        w.setnchannels(2);w.setsampwidth(2);w.setframerate(RATE);w.writeframes(pcm.tobytes())

def encode(wav,mp3,bitrate='192k'):
    subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-i',str(wav),'-c:a','libmp3lame','-b:a',bitrate,'-map_metadata','-1',str(mp3)],check=True)

if __name__=='__main__':
    with tempfile.TemporaryDirectory() as tmp:
        tmp=Path(tmp); samples={}
        for name,duration,peak,design in SPECS:
            pcm=render(name,duration,peak,design);samples[name]=pcm
            wav=tmp/(name+'.wav');write_wav(wav,pcm);encode(wav,DEST/(name+'.mp3'))
            print(f'{name:23s} {duration:5.3f}s  peak {20*np.log10(peak):5.1f} dBFS  RMS {20*np.log10(np.sqrt(np.mean((pcm.astype(float)/32768)**2))):5.1f} dBFS')
        # Separate the interface from the game effects, with natural gaps.
        reels={
            'Menue':['ui-click','ui-back','ui-confirm','ui-delete','favorite-on','favorite-off','notification','player-change'],
            'Spiel':['game-start','blobben-card-deal','blobben-card-draw','card-draw','pyramid-card-reveal','card-flip','collect-card','remove-card','correct','wrong','success','game-finish']
        }
        silence=np.zeros((round(.47*RATE),2),dtype=np.int16)
        for label,order in reels.items():
            reel=np.concatenate([np.concatenate((samples[n],silence)) for n in order])
            wav=tmp/(label+'.wav');write_wav(wav,reel)
            encode(wav,Path('/tmp/BLOBBA-Studio-II-'+label+'.mp3'),'256k')
