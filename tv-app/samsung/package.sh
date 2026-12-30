#!/bin/sh
# Makes GoGoGo.wgt, unsigned. Samsung TVs only install it once it is signed for that TV (see README.md)
cd "$(dirname "$0")" && rm -f GoGoGo.wgt && zip -q -X GoGoGo.wgt config.xml index.html app.js icon.png && echo "tv-app/samsung/GoGoGo.wgt"
