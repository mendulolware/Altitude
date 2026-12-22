#!/bin/sh
# Runs one Blender script headless and logs it: ./run.sh skier [log-suffix]
mkdir -p shots
L=shots/$1$2.log; "/c/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b --factory-startup --python blender/$1.py > $L 2>&1; echo "$1$2 exit $?"; grep -E "Error|cloth [0-9]|EXPORT|TRIS|, line [0-9]+" $L | tail -15
