#!/bin/zsh
# stitch.sh <run dir> : frames/%04d.jpg (a screenshot every ~0.25 s with the tile-state map in the corner) -> movie.mp4 (4 fps) and contact.jpg (every 4th frame, 4 x N)
cd $1 || exit 1
n=$(ls frames | wc -l | tr -d ' ')
ffmpeg -y -loglevel error -framerate 4 -i frames/%04d.jpg -vf "scale=iw:-2,format=yuv420p" -c:v libx264 -crf 24 movie.mp4
ffmpeg -y -loglevel error -framerate 4 -i frames/%04d.jpg -vf "select='not(mod(n,6))',scale=480:-2,tile=3x4" -frames:v 1 -update 1 contact.jpg
echo "$n frames -> $1/movie.mp4 contact.jpg"
