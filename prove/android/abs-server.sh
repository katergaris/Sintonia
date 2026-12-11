#!/bin/bash
# Server Audiobookshelf vero (Docker) con un libro m4b con capitoli, per la prova dell'app sull'emulatore.
# Utente amministratore root / rootpw, libreria "Libri" su /audiobooks. Esito in uscita/abs-server.log.
cd "$(dirname "$0")"; mkdir -p uscita
L=uscita/abs-server.log; : > $L
D=/tmp/abs; mkdir -p "$D/libri/Autore R/Libro ABS" "$D/config" "$D/metadata"
ffmpeg -v error -y -f lavfi -i "sine=frequency=440:duration=300" -ac 1 -c:a aac -b:a 48k /tmp/abs-base.m4a
printf ';FFMETADATA1\ntitle=Libro ABS\nartist=Autore R\nalbum=Libro ABS\n[CHAPTER]\nTIMEBASE=1/1000\nSTART=0\nEND=60000\ntitle=Apertura\n[CHAPTER]\nTIMEBASE=1/1000\nSTART=60000\nEND=180000\ntitle=Centro\n[CHAPTER]\nTIMEBASE=1/1000\nSTART=180000\nEND=300000\ntitle=Chiusura\n' > /tmp/abs-cap.txt
ffmpeg -v error -y -i /tmp/abs-base.m4a -i /tmp/abs-cap.txt -map 0:a -map_metadata 1 -map_chapters 1 -c copy "$D/libri/Autore R/Libro ABS/Libro ABS.m4b"
docker run -d --name abs -p 13378:80 -v "$D/libri:/audiobooks" -v "$D/config:/config" -v "$D/metadata:/metadata" ghcr.io/advplyr/audiobookshelf:latest >> $L 2>&1
for i in $(seq 1 60); do curl -sf http://127.0.0.1:13378/status >> $L 2>&1 && break; sleep 2; done
echo >> $L
curl -s -X POST http://127.0.0.1:13378/init -H 'Content-Type: application/json' -d '{"newRoot":{"username":"root","password":"rootpw"}}' >> $L 2>&1; echo >> $L
TOK=$(curl -s -X POST http://127.0.0.1:13378/login -H 'Content-Type: application/json' -H 'x-return-tokens: true' -d '{"username":"root","password":"rootpw"}' | tee -a $L | jq -r '.user.accessToken // .user.token')
echo; echo "token: ${TOK:0:12}…" >> $L
LIB=$(curl -s -X POST http://127.0.0.1:13378/api/libraries -H "Authorization: Bearer $TOK" -H 'Content-Type: application/json' \
  -d '{"name":"Libri","folders":[{"fullPath":"/audiobooks"}],"mediaType":"book"}' | tee -a $L | jq -r '.id')
echo; echo "libreria: $LIB" >> $L
curl -s -X POST "http://127.0.0.1:13378/api/libraries/$LIB/scan" -H "Authorization: Bearer $TOK" >> $L 2>&1
for i in $(seq 1 30); do
  N=$(curl -s "http://127.0.0.1:13378/api/libraries/$LIB/items?limit=0" -H "Authorization: Bearer $TOK" | jq '.results | length')
  [ "$N" -ge 1 ] 2>/dev/null && break; sleep 2
done
echo "libri nella libreria: $N" >> $L
curl -s "http://127.0.0.1:13378/api/libraries/$LIB/items?limit=0&minified=1" -H "Authorization: Bearer $TOK" | jq -c '.results[0] | {id, media: {duration: .media.duration, metadata: .media.metadata}}' >> $L
# senza token l'audio non si deve poter scaricare
IT=$(curl -s "http://127.0.0.1:13378/api/libraries/$LIB/items?limit=0" -H "Authorization: Bearer $TOK" | jq -r '.results[0].id')
echo "elemento: $IT" >> $L
cat $L
