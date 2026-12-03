#!/bin/bash
# Prepara audio finti e server, installa l'APK e lancia la prova.
cd "$(dirname "$0")"; mkdir -p uscita dati
ffmpeg -v error -y -f lavfi -i "sine=frequency=330:duration=600" -ac 1 -b:a 64k dati/lungo.mp3
printf ';FFMETADATA1\n[CHAPTER]\nTIMEBASE=1/1000\nSTART=0\nEND=10000\ntitle=Sigla\n[CHAPTER]\nTIMEBASE=1/1000\nSTART=10000\nEND=20000\ntitle=Sponsor\n[CHAPTER]\nTIMEBASE=1/1000\nSTART=20000\nEND=600000\ntitle=Intervista\n' > dati/cap.txt
ffmpeg -v error -y -i dati/lungo.mp3 -i dati/cap.txt -map_metadata 1 -map_chapters 1 -c copy -id3v2_version 3 dati/capitoli.mp3
mkdir -p dati/hls && ffmpeg -v error -y -stream_loop -1 -t 900 -i dati/lungo.mp3 -c:a aac -b:a 64k -f hls -hls_time 4 -hls_list_size 0 dati/hls/r.m3u8
i=0; for c in 0x1d6fa5 0xd9a521 0x7a2e8c 0x2f7d32; do ffmpeg -v error -y -f lavfi -i color=c=$c:s=600x600 -frames:v 1 dati/cop$i.png; i=$((i+1)); done
node server.mjs > uscita/server.log 2>&1 & SRV=$!
adb wait-for-device; adb reverse tcp:8765 tcp:8765
adb shell settings put global hide_error_dialogs 1; sleep 25; adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS > /dev/null
adb install -r -g ../../android/app/build/outputs/apk/debug/app-debug.apk
adb logcat -c; adb logcat -v time > uscita/logcat.txt & LOG=$!
node prova.mjs 2>&1 | tee uscita/esito.txt; R=${PIPESTATUS[0]}
kill $LOG $SRV 2>/dev/null
grep -nE 'FATAL EXCEPTION|ANR in com.perpetux|AndroidRuntime|com.perpetux.sintonia.*(crash|died)' uscita/logcat.txt | head -40 > uscita/crash.txt
grep -E 'Capacitor/Console|WM-|ExoPlayer|MediaSession|com.perpetux' uscita/logcat.txt | tail -3000 > uscita/app.log; rm -f uscita/logcat.txt
exit 0
