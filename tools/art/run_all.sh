#!/bin/sh
# Whole art pipeline: raw -> processed -> game. Raw art in assets/raw/art is never edited.
cd "$(dirname "$0")" && python3 bg.py && python3 objects.py > /dev/null && python3 snow.py > /dev/null && python3 paper_bgs.py > /dev/null && python3 export_game.py
