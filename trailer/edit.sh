#!/bin/sh
# Joins the rendered shots, grades them, adds film grain and widescreen bars, and lays in the sound.
cd "$(dirname "$0")/out" || exit 1
python -c "import json;print('\n'.join(\"file '%s.mp4'\"%s['id'] for s in json.load(open('meta.json'))))" > list.txt
ffmpeg -y -loglevel error -f concat -safe 0 -i list.txt -i mix.wav -filter_complex "[0:v]scale=in_color_matrix=bt601,format=gbrp,curves=master='0/0 0.22/0.20 0.5/0.495 0.78/0.785 1/0.99':blue='0/0.02 0.5/0.505 1/0.995',colorbalance=rs=-0.03:bs=0.0:rh=0.006:bh=-0.004,eq=saturation=1.0,unsharp=5:5:0.35,noise=alls=2:allf=t,pad=1920:1080:0:138:black,scale=out_color_matrix=bt709,format=yuv420p[v];[1:a]volume=-3dB,alimiter=limit=0.80:level=disabled:attack=3:release=60[a]" -map "[v]" -map "[a]" -r 24 -c:v libx264 -preset medium -crf 20 -maxrate 14M -bufsize 28M -profile:v high -color_primaries bt709 -color_trc bt709 -colorspace bt709 -c:a aac -b:a 256k -movflags +faststart "../Fall Line trailer.mp4"
