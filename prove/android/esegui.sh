#!/bin/bash
# Prepara audio finti e server, installa l'APK e lancia la prova.
cd "$(dirname "$0")"; mkdir -p uscita dati
ffmpeg -v error -y -f lavfi -i "sine=frequency=330:duration=600" -ac 1 -b:a 64k dati/lungo.mp3
printf ';FFMETADATA1\n[CHAPTER]\nTIMEBASE=1/1000\nSTART=0\nEND=10000\ntitle=Sigla\n[CHAPTER]\nTIMEBASE=1/1000\nSTART=10000\nEND=20000\ntitle=Sponsor\n[CHAPTER]\nTIMEBASE=1/1000\nSTART=20000\nEND=600000\ntitle=Intervista\n' > dati/cap.txt
ffmpeg -v error -y -i dati/lungo.mp3 -i dati/cap.txt -map_metadata 1 -map_chapters 1 -c copy -id3v2_version 3 dati/capitoli.mp3
# audiolibro m4b vero con capitoli (come lo scrive ffmpeg)
ffmpeg -v error -y -i dati/lungo.mp3 -i dati/cap.txt -map 0:a -map_metadata 1 -map_chapters 1 -c:a aac -b:a 48k -t 600 dati/libro.m4b
mkdir -p dati/hls && ffmpeg -v error -y -stream_loop -1 -t 900 -i dati/lungo.mp3 -c:a aac -b:a 64k -f hls -hls_time 4 -hls_list_size 0 dati/hls/r.m3u8
i=0; for c in 0x1d6fa5 0xd9a521 0x7a2e8c 0x2f7d32; do ffmpeg -v error -y -f lavfi -i color=c=$c:s=600x600 -frames:v 1 dati/cop$i.png; i=$((i+1)); done
node server.mjs > uscita/server.log 2>&1 & SRV=$!
adb wait-for-device; adb reverse tcp:8765 tcp:8765; adb reverse tcp:13378 tcp:13378
adb shell settings put global hide_error_dialogs 1; sleep 25; adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS > /dev/null
adb install -r -g ../../android/app/build/outputs/apk/debug/app-debug.apk
# musica sul telefono: 2 album da 3 brani (il primo con copertina), poi scansione di MediaStore
for a in 1 2; do for t in 1 2 3; do
  if [ $a = 1 ]; then ffmpeg -v error -y -f lavfi -i "sine=frequency=$((300+a*40+t*20)):duration=20" -i dati/cop1.png -map 0:a -map 1:v -c:a libmp3lame -b:a 64k -c:v mjpeg -disposition:v attached_pic -id3v2_version 3 -metadata title="Brano $a$t" -metadata artist="Artista $a" -metadata album="Album $a" -metadata track=$t dati/m$a$t.mp3
  else ffmpeg -v error -y -f lavfi -i "sine=frequency=$((300+a*40+t*20)):duration=20" -c:a libmp3lame -b:a 64k -id3v2_version 3 -metadata title="Brano $a$t" -metadata artist="Artista $a" -metadata album="Album $a" -metadata track=$t dati/m$a$t.mp3; fi
done; done
adb shell mkdir -p /sdcard/Music/Prova; adb push dati/m1*.mp3 dati/m2*.mp3 /sdcard/Music/Prova/ > /dev/null
adb shell content call --uri content://media --method scan_volume --arg external_primary > /dev/null 2>&1
for f in dati/m1*.mp3 dati/m2*.mp3; do adb shell am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d "file:///sdcard/Music/Prova/$(basename $f)" > /dev/null 2>&1; done
adb shell content query --uri content://media/external/audio/media --projection title:artist:album > uscita/mediastore.txt 2>&1
adb logcat -c; adb logcat -v time > uscita/logcat.txt & LOG=$!
node prova.mjs 2>&1 | tee uscita/esito.txt; R=${PIPESTATUS[0]}
kill $LOG $SRV 2>/dev/null
grep -nE 'FATAL EXCEPTION|ANR in com.perpetux|AndroidRuntime|com.perpetux.sintonia.*(crash|died)' uscita/logcat.txt | head -40 > uscita/crash.txt
grep -E 'Capacitor/Console|WM-|ExoPlayer|MediaSession|com.perpetux' uscita/logcat.txt | tail -3000 > uscita/app.log; rm -f uscita/logcat.txt
exit 0
