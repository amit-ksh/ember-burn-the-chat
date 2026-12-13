# Builds out/ember-demo.mp4 from record.mjs output: title card, captioned footage with sound, end card.
# Frames arrive at uneven times (CDP screencast), so they are timed with an ffconcat list.
import json, os, subprocess

HERE = os.path.dirname(os.path.abspath(__file__)).replace('\\', '/')
OUT = f'{HERE}/out'
SERIF = 'C:/Windows/Fonts/georgiab.ttf'
SERIF_I = 'C:/Windows/Fonts/georgiai.ttf'
BODY = 'C:/Windows/Fonts/seguisb.ttf'
CREAM = '0xFDE6A0'
INK = '0x2B1A12'
RED = '0xC8362E'

def esc_path(p):
    return p.replace(':', '\\:')

def text_file(name, text):
    path = f'{OUT}/txt_{name}.txt'
    with open(path, 'w', encoding='utf8') as f:
        f.write(text)
    return esc_path(path)

def run(args):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', *args], check=True)

def card(name, seconds, lines):
    draws = [f"drawbox=x=150:y=150:w=1620:h=780:color={INK}:t=fill", f"drawbox=x=138:y=138:w=1620:h=780:color=0xFFF6DF:t=fill",
             f"drawbox=x=138:y=138:w=1620:h=780:color={INK}:t=8"]
    for i, (text, font, size, color, y) in enumerate(lines):
        draws.append(f"drawtext=fontfile='{esc_path(font)}':textfile='{text_file(f'{name}{i}', text)}':fontsize={size}:fontcolor={color}:x=(w-text_w)/2:y={y}")
    vf = ','.join(draws) + f",fade=t=in:st=0:d=0.4,fade=t=out:st={seconds-0.4}:d=0.4"
    run(['-f', 'lavfi', '-i', f'color=c={CREAM}:s=1920x1080:d={seconds}:r=30', '-f', 'lavfi', '-i', f'anullsrc=r=48000:cl=stereo', '-t', str(seconds),
         '-vf', vf, '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', '30', '-c:a', 'aac', '-b:a', '160k', f'{OUT}/{name}.mp4'])

# 1. Title card.
card('intro', 4, [
    ('Ember', SERIF, 150, RED, 300),
    ('Burn the chat.', SERIF_I, 64, INK, 500),
    ('Ask the fire anything. Toss the wall of chat text in,', BODY, 40, INK, 650),
    ('and it rises back as UI you can use, built live with OpenUI.', BODY, 40, INK, 710),
])

# 2. Footage from frames, timed by their capture timestamps, plus the recorded sound.
meta = json.load(open(f'{OUT}/frames.json', encoding='utf8'))
frames = meta['frames']
with open(f'{OUT}/frames.ffconcat', 'w') as f:
    f.write('ffconcat version 1.0\n')
    for i, fr in enumerate(frames):
        nxt = frames[i + 1]['t'] if i + 1 < len(frames) else meta['end']
        f.write(f"file 'frames/{fr['file']}'\nduration {max(0.001, nxt - fr['t']):.4f}\n")
    f.write(f"file 'frames/{frames[-1]['file']}'\n")
captions = json.load(open(f'{OUT}/captions.json', encoding='utf8'))
draws = [f"pad=1920:1080:0:0:color={INK}"]
for i, c in enumerate(captions):
    draws.append(f"drawtext=fontfile='{esc_path(BODY)}':textfile='{text_file(f'cap{i}', c['text'])}':fontsize=34:fontcolor=0xFFF1C9:x=(w-text_w)/2:y=1016+(64-text_h)/2-2:enable='between(t,{c['start']:.2f},{c['end']:.2f})'")
vf = ','.join(draws) + ',fps=30,fade=t=in:st=0:d=0.3'
args = ['-f', 'concat', '-safe', '0', '-i', f'{OUT}/frames.ffconcat']
if os.path.exists(f'{OUT}/audio.webm'):
    offset = json.load(open(f'{OUT}/audio.json'))['offset']
    args += ['-itsoffset', f'{offset:.3f}', '-i', f'{OUT}/audio.webm', '-map', '0:v', '-map', '1:a', '-af', 'apad', '-shortest']
else:
    args += ['-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo', '-map', '0:v', '-map', '1:a', '-shortest']
run([*args, '-vf', vf, '-c:v', 'libx264', '-crf', '19', '-pix_fmt', 'yuv420p', '-r', '30', '-c:a', 'aac', '-b:a', '160k', '-ar', '48000', '-ac', '2', f'{OUT}/body.mp4'])

# 3. End card.
card('outro', 5, [
    ('Ember', SERIF, 110, RED, 250),
    ('Checklists, tables, charts, timers and follow-ups,', BODY, 40, INK, 430),
    ('streamed from Amazon Bedrock as OpenUI Lang, rendered in 3D and WebXR.', BODY, 40, INK, 490),
    ('Works in the browser, on a phone, and in a VR headset.', BODY, 40, INK, 550),
    ('#OpenUIBuildathon   @openuidev   Burn The Chat', SERIF_I, 44, RED, 700),
])

# 4. Join.
with open(f'{OUT}/parts.txt', 'w') as f:
    for p in ('intro', 'body', 'outro'):
        f.write(f"file '{OUT}/{p}.mp4'\n")
run(['-f', 'concat', '-safe', '0', '-i', f'{OUT}/parts.txt', '-c:v', 'libx264', '-crf', '20', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k',
     '-movflags', '+faststart', f'{OUT}/ember-demo.mp4'])
for f in os.listdir(OUT):
    if f.startswith('txt_') or f in ('intro.mp4', 'body.mp4', 'outro.mp4', 'parts.txt', 'frames.ffconcat'):
        os.remove(f'{OUT}/{f}')
print('done', f'{OUT}/ember-demo.mp4')
