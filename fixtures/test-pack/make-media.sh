#!/bin/sh
# Makes every picture, sound and clip the test pack uses, from nothing but this Mac:
# ffmpeg (with libfreetype, libmp3lame, libx264) and `say` with an English voice.
set -eu
cd "$(dirname "$0")"
FONT=/System/Library/Fonts/Supplemental/Arial\ Bold.ttf
mkdir -p media/Images media/Audio media/Video

# A labelled card: colour, then one or two lines of text.
card() {
  out=$1 colour=$2 line1=$3 line2=${4:-}
  ffmpeg -loglevel error -y -f lavfi -i "color=c=${colour}:s=800x500" -frames:v 1 \
    -vf "drawtext=fontfile='${FONT}':text='${line1}':fontcolor=white:fontsize=72:x=(w-tw)/2:y=(h-th)/2-40,drawtext=fontfile='${FONT}':text='${line2}':fontcolor=white@0.8:fontsize=36:x=(w-tw)/2:y=(h-th)/2+60" \
    -q:v 4 "media/Images/${out}"
}

ffmpeg -loglevel error -y -f lavfi -i "color=c=0x1b2340:s=900x320" -frames:v 1 \
  -vf "drawtext=fontfile='${FONT}':text='TEST PACK':fontcolor=0xffc53d:fontsize=96:x=(w-tw)/2:y=(h-th)/2" \
  media/Images/logo.png

card only-picture.jpg 0x2e7d32 'Picture only' 'a question with no text'
card circle.jpg 0x1565c0 '●' 'text and picture together'
card step-picture.jpg 0x6a1b9a 'Step 2 of 3' 'a picture for 2 seconds'
card timed.jpg 0xad1457 '2 seconds' 'duration=2'
card answer.jpg 0x00695c 'The answer' 'a picture in the answer'
card option-a.jpg 0xc62828 'A'
card option-b.jpg 0x1565c0 'B'
card option-c.jpg 0x2e7d32 'C'
card option-d.jpg 0xef6c00 'D'
card final-picture.jpg 0x37474f 'Final' 'a picture question'

# A picture-point question's picture: one yellow square to find, centred at 600,350 of
# 800x500 — the right answer 0.75,0.7 with the ratio 1.6.
ffmpeg -loglevel error -y -f lavfi -i "color=c=0x263238:s=800x500" -frames:v 1 \
  -vf "drawbox=x=580:y=330:w=40:h=40:color=0xffc53d:t=fill" -q:v 4 media/Images/point.jpg

# The voice, then a plain tone.
say -v Samantha -o media/Audio/voice.aiff 'This is a test sound. What word did I say last? Watermelon.'
ffmpeg -loglevel error -y -i media/Audio/voice.aiff -ac 1 -b:a 64k media/Audio/voice.mp3
rm media/Audio/voice.aiff
ffmpeg -loglevel error -y -f lavfi -i "sine=frequency=660:duration=3" -ac 1 -b:a 64k media/Audio/tone.mp3

# Four seconds of test pattern with a tone under it.
ffmpeg -loglevel error -y -f lavfi -i "testsrc2=s=640x360:d=4:r=25" \
  -f lavfi -i "sine=frequency=440:duration=4" \
  -c:v libx264 -pix_fmt yuv420p -preset veryfast -crf 30 -c:a aac -b:a 64k -shortest \
  -movflags +faststart media/Video/pattern.mp4
