"""New semantic cues in the *unchanged Studio II* sonic palette.

Do not re-render the existing approved palette. Use the same instruments,
same room and mastering chain as the preferred release, with different
melodic and rhythmic gestures. No additional high-frequency oscillators.
"""
from pathlib import Path
import importlib.util
import subprocess
import tempfile
import sys
sys.dont_write_bytecode = True
import numpy as np
from scipy.io import wavfile
from scipy.signal import resample_poly, butter, sosfilt

source = Path(__file__).with_name('generate-studio-sounds.py')
spec = importlib.util.spec_from_file_location('studio_ii', source)
studio = importlib.util.module_from_spec(spec)
assert spec.loader
spec.loader.exec_module(studio)
r, b, c, f = studio.resonator, studio.bubble, studio.cushion, studio.physical_card

# Short gestures for ordinary actions, no long arpeggios or stacked chimes.
# Distinction comes from material, pitch movement and decay, not volume.
def nav_open(m):
    r(m,65,0,.165,.20,0,'silk')
def confirm(m):
    r(m,69,0,.175,.20,0,'silk')
def panel_open(m):
    b(m,330,405,0,.14,.20,0,.013,.085)
def panel_close(m):
    b(m,390,300,0,.13,.20,0,.011,.078)
def settings_open(m):
    r(m,66,0,.108,.20,0,'wood')
def roster_open(m):
    r(m,67,0,.195,.20,0,'silk')
def select(m):
    r(m,72,0,.10,.20,0,'wood')
def toggle_on(m):
    b(m,395,465,0,.108,.20,0,.007,.063)
def toggle_off(m):
    b(m,395,312,0,.10,.20,0,.007,.06)
def player_add(m):
    b(m,330,440,0,.165,.20,0,.012,.09)
def player_remove(m):
    r(m,59,0,.135,.20,0,'wood')
def avatar_select(m):
    r(m,71,0,.182,.20,0,'silk')
def card_info_open(m):
    r(m,64,0,.142,.20,0,'silk')
def step_up(m):
    r(m,75,0,.085,.20,0,'wood')
def step_down(m):
    r(m,68,0,.09,.20,0,'wood')
# User-approved A variants. Render directly from a clean signal and the original
# PCM card recording, with no compression, EQ or time stretching.
def final_a(name, output):
    rate=studio.RATE
    time=studio.time
    smooth=studio.smooth
    if name=='player-change':
        def note(hz,d,gain,attack=.011,decay=.065):
            t=time(d);ph=2*np.pi*hz*t
            return gain*(np.sin(ph)+.12*np.sin(2*ph)*np.exp(-t/.033))*smooth(t/attack)*np.exp(-t/decay)*smooth((t[-1]-t)/.036)
        x=np.zeros(round(.24*rate))
        n=note(330,.12,.90);x[:len(n)]+=n
        n=note(415,.15,.57,.010,.067);i=round(.068*rate);x[i:i+len(n)]+=n
        peak,duration=.17,.27
    else:
        source=Path(__file__).with_name('audio-source')/'cut.wav'
        sr,y=wavfile.read(source)
        assert sr==44100 and y.ndim==1 and y.dtype==np.int16
        x=resample_poly(y[round(.012*sr):round(.171*sr)].astype(float)/32768,160,147)
        t=time(len(x)/rate)
        x=x*smooth(t/.003)*smooth((t[-1]-t)/.022)
        peak,duration=.25,.25
    x=x*peak/np.max(np.abs(x))
    lead=round(.012*rate)
    x=np.pad(x,(lead,max(0,round(duration*rate)-len(x)-lead)))
    with tempfile.TemporaryDirectory() as tmp:
        wav=Path(tmp)/'cue.wav'
        wavfile.write(wav,rate,np.int16(x*32767))
        studio.encode(wav,output)
    return 20*np.log10(np.sqrt(np.mean(x*x)))

# Original approved Karte 1: retain the exact mastering chain and separate
# short slide for reduced motion / private card backs.
def decode_stereo(source):
    return np.frombuffer(subprocess.check_output([
        'ffmpeg', '-v', 'error', '-i', str(source), '-f', 'f32le',
        '-ac', '2', '-ar', '48000', '-'
    ]), np.float32).reshape(-1, 2).astype(float)

def source_cue(filename, target_db, cap):
    rate = 48000
    y = decode_stereo(Path(__file__).with_name('audio-source') / filename)
    w = np.sqrt(np.mean(np.pad(y, ((0, 480-len(y)%480), (0, 0))).reshape(-1, 480, 2)**2, axis=(1, 2)))
    active = np.where(w > max(w)*.033)[0]
    y = y[max(0, active[0]*480-480):min(len(y), (active[-1]+1)*480+960)]
    y = sosfilt(butter(1, 45, btype='highpass', fs=rate, output='sos'), y, axis=0)
    peak, rms = np.max(np.abs(y)), np.sqrt(np.mean(y*y))
    y *= min(10**(target_db/20)/rms, cap/peak)
    n = min(round(.002*rate), len(y)//2)
    y[:n] *= np.linspace(0, 1, n)[:, None]
    n = min(round(.012*rate), len(y)//2)
    y[-n:] *= np.linspace(1, 0, n)[:, None]
    return np.pad(y, ((round(.008*rate), round(.018*rate)), (0, 0)))

def encode_reference(y, output):
    with tempfile.TemporaryDirectory() as tmp:
        wav = Path(tmp)/'cue.wav'
        wavfile.write(wav, 48000, np.int16(y*32767))
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(wav),
            '-c:a', 'libmp3lame', '-b:a', '256k', '-map_metadata', '-1', str(output)], check=True)
    return 20*np.log10(np.sqrt(np.mean(y*y)))

def approved_card_draw(output):
    return encode_reference(source_cue('card-slide-8.ogg', -26, .42), output)

def card_turn(output):
    # Measured card animation: 0-162 ms lifts, 162-450 ms approaches
    # edge-on, 450-900 ms turns face-on. Most visible rotation is 450-620 ms.
    rate = 48000
    y = np.zeros((round(.9*rate), 2))
    draw = source_cue('card-slide-8.ogg', -26, .42)
    y[:len(draw)] = draw
    # Leave the approved slide entirely intact. The following air movement
    # blooms as the card turns and fades naturally before it settles.
    start, end = round(.276*rate), round(.855*rate)
    t = np.linspace(0, 1, end-start)
    envelope = np.sin(np.pi*t)**2 * (1-.32*t)
    generator = np.random.default_rng(6257)
    noise = generator.standard_normal((len(t), 2))
    warm = sosfilt(butter(2, [260, 940], btype='bandpass', fs=rate, output='sos'), noise, axis=0)
    air = sosfilt(butter(2, [720, 2050], btype='bandpass', fs=rate, output='sos'), noise, axis=0)
    # A gentle increase in brightness then decay, no pitched whistle or click.
    movement = warm*.74 + air*(.15+.28*np.sin(np.pi*t))[:, None]
    movement *= envelope[:, None]
    actual_card = decode_stereo(Path(__file__).with_name('audio-source')/'bapttx-card.mp3')
    actual_card = sosfilt(butter(2, [180, 1600], btype='bandpass', fs=rate, output='sos'), actual_card, axis=0)
    actual_card = np.pad(actual_card, ((0, max(0, len(t)-len(actual_card))), (0, 0)))[:len(t)]
    actual_card *= envelope[:, None]
    movement *= .016 / max(1e-8, np.sqrt(np.mean(movement**2)))
    actual_card *= .009 / max(1e-8, np.sqrt(np.mean(actual_card**2)))
    movement += actual_card
    movement *= min(1, .10/np.max(np.abs(movement)))
    y[start:end] += movement
    return encode_reference(y, output)

def player_forward(output):
    # A single low ascending motion, no two-note melody. Trim the tail
    # smoothly near the end of the card's 180 ms departure.
    y = source_cue('maximize_008.ogg', -28, .15)
    end = min(len(y), round(.228*48000))
    y = y[:end].copy()
    tail = min(round(.05*48000), len(y))
    y[-tail:] *= np.linspace(1, 0, tail)[:, None]
    return encode_reference(y, output)

def answer_correct(m):
    f(m,'card-draw',.112,.229,.006,.12,.17,-.08)
    r(m,71,.10,.22,.21,.08,'silk')
def answer_wrong(m):
    f(m,'card-draw',.112,.229,.006,.12,.17,-.08)
    r(m,60,.10,.21,.20,.08,'wood')


SPECS=[
    ('nav-open',.205,.18,nav_open),('ui-confirm',.22,.19,confirm),
    ('player-change',.228,.15,None),('panel-open',.19,.175,panel_open),
    ('panel-close',.18,.16,panel_close),('settings-open',.15,.16,settings_open),
    ('roster-open',.23,.18,roster_open),('ui-select',.145,.155,select),
    ('toggle-on',.155,.17,toggle_on),('toggle-off',.145,.16,toggle_off),
    ('player-add',.21,.185,player_add),('player-remove',.18,.165,player_remove),
    ('avatar-select',.22,.185,avatar_select),('card-info-open',.185,.17,card_info_open),
    ('step-up',.13,.14,step_up),('step-down',.13,.14,step_down),
    ('blobben-card-draw',.306,.42,None),('blobben-card-turn',.90,.42,None),
    ('answer-correct',.43,.26,answer_correct),('answer-wrong',.42,.235,answer_wrong),
]

if __name__ == '__main__':
    selected=set(sys.argv[1:])
    with tempfile.TemporaryDirectory() as tmp:
        tmp=Path(tmp)
        for name,duration,peak,design in SPECS:
            if selected and name not in selected: continue
            if design is None:
                output=studio.DEST/(name+'.mp3')
                rms={'blobben-card-draw':approved_card_draw,'blobben-card-turn':card_turn,'player-change':player_forward}[name](output)
                print(name,round(rms,1),'dBFS RMS')
                continue
            pcm=studio.render(name,duration,peak,design)
            wav=tmp/(name+'.wav');studio.write_wav(wav,pcm);studio.encode(wav,studio.DEST/(name+'.mp3'))
            print(name,round(20*np.log10(np.sqrt(np.mean((pcm.astype(float)/32768)**2))),1),'dBFS RMS')
        # Include familiar original cues on both sides of the actual new
        # samples so the comparison uses the same sound level and encoding.
        reel=['player-change','nav-open','ui-confirm','settings-open','roster-open','panel-close','ui-select',
            'toggle-on','toggle-off','player-add','player-remove','avatar-select',
            'blobben-card-turn','blobben-card-deal']
        samples=[np.frombuffer(subprocess.check_output(['ffmpeg','-v','error','-i',str(studio.DEST/(n+'.mp3')),
            '-f','s16le','-ac','2','-ar',str(studio.RATE),'-']),np.int16).reshape(-1,2) for n in reel]
        silence=np.zeros((round(.42*studio.RATE),2),dtype=np.int16)
        pcm=np.concatenate([np.concatenate((sample,silence)) for sample in samples])
        wav=tmp/'preview.wav';studio.write_wav(wav,pcm);studio.encode(wav,Path('/tmp/BLOBBA-Soundstil-II-Neue-Aktionen.mp3'),'256k')
