<p align="center"><img src="fastlane/metadata/android/en-US/images/icon.png" width="120" alt=""></p>
<h1 align="center">Sintonia</h1>
<p align="center"><b>Podcasts, radio and your music. Free and complete: no ads, no subscriptions, no account.</b></p>

<p align="center">
  <a href="https://github.com/katergaris/Sintonia/releases"><img alt="Release" src="https://img.shields.io/github/v/release/katergaris/Sintonia?include_prereleases&label=release&color=e2531f"></a>
  <a href="https://github.com/katergaris/Sintonia/releases"><img alt="Downloads" src="https://img.shields.io/github/downloads/katergaris/Sintonia/total?color=1f1c18"></a>
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-1f1c18"></a>
  <img alt="Android 7+" src="https://img.shields.io/badge/Android-7%2B-1f1c18">
  <a href="https://ko-fi.com/perpetux"><img alt="Ko-fi" src="https://img.shields.io/badge/support-Ko--fi-e2531f"></a>
</p>

<p align="center">
  <a href="README.it.md">Italiano</a> ·
  <a href="#download">Download</a> ·
  <a href="#features">Features</a> ·
  <a href="https://katergaris.github.io/Sintonia/privacy.html">Privacy</a> ·
  <a href="CONTRIBUTING.md">Contributing</a>
</p>

<p align="center">
  <img src="fastlane/metadata/android/en-US/images/phoneScreenshots/1.jpg" width="19%" alt="Library">
  <img src="fastlane/metadata/android/en-US/images/phoneScreenshots/2.jpg" width="19%" alt="Podcast">
  <img src="fastlane/metadata/android/en-US/images/phoneScreenshots/4.jpg" width="19%" alt="Player">
  <img src="fastlane/metadata/android/en-US/images/phoneScreenshots/5.jpg" width="19%" alt="Queue">
  <img src="fastlane/metadata/android/en-US/images/phoneScreenshots/6.jpg" width="19%" alt="Radio">
</p>

## Why Sintonia

Most podcast apps lock the good parts behind a subscription: folders, bookmarks, chapters, themes, sync.
Sintonia gives everything to everyone, for free, and keeps your data on your phone. There is no server and no
tracking. The code is open source under the MIT license.

## Features

**Your library, your way**
- Artwork grid you arrange by dragging, with folders in four sizes, like on your home screen
- Any podcast can be small, wide or large, with its next episode ready to play
- Long press, pinch to multi-select, drag several items at once

**Podcasts**
- Search millions of podcasts (Apple Podcasts directory) or add any RSS feed; OPML import and export
- Sort by date or length, seasons in order for serial shows; archive, multi-select, swipe actions
- Queue with total length; downloads with global and per-podcast rules that keep going with the app closed
- Per-podcast speed, trim silence, voice boost, chapters (feed and ID3), show notes, named bookmarks
- Sleep timer, skip intro and outro, notifications for new episodes of the podcasts you choose
- Resumes exactly where you stopped, even if Android kills the app in the background

**Radio**
- Thousands of stations from [radio-browser.info](https://www.radio-browser.info), by country and genre
- Favourites in the same grid with folders and sizes, the song now playing, automatic reconnection
- Add any station by URL (also M3U and PLS), HLS streams supported

**Music** (the songs on your phone)
- Albums, artists, songs, genres, folders and playlists, with sorting, intelligent sorting and fast scroll
- A Favourites grid you arrange yourself, with folders and sizes
- A real queue: drag to reorder, swipe to remove; shuffle that shows the real play order
- Album types (album, EP, single, live, compilation…), multiple artists per song, song properties, share
- Fixes tags and finds missing covers with MusicBrainz, Deezer and iTunes, in the app or written to the files
- ReplayGain volume normalization, play when headphones connect, rewind before skipping back

**And more**
- Light and dark theme; English, Italian, Spanish, French and German
- Full backup to a file; optional sync between phones through your own Google Drive (hidden app folder)
- Controls from headphones, notification, lock screen and Bluetooth

## Download

| Where | What |
|---|---|
| **GitHub Releases** | [Versioned releases](https://github.com/katergaris/Sintonia/releases) and the [latest build](https://github.com/katergaris/Sintonia/releases/tag/ultima) (APK, built from `main` on every change) |
| **Obtainium** | Add `https://github.com/katergaris/Sintonia` in [Obtainium](https://github.com/ImranR98/Obtainium) to get updates automatically |
| **Google Play** | Coming soon |

The APK from GitHub and the Play Store app are signed with different keys: to switch from one to the other,
export a full backup (More → Backup), uninstall, install the other one and restore it.

## Support the project

Sintonia is free and will stay free. If you want to help with the costs, the GitHub build has a link to
[Ko-fi](https://ko-fi.com/perpetux); the Play Store version offers two optional tips through Google Play.
Nothing is ever unlocked by paying. Supporters who wish can appear on the
[supporters list](https://perpetux.it/sintonia).

## Privacy

Sintonia has no account, no analytics and no server of its own. Your library, progress and settings stay on the
phone. The app only talks to the services you use: podcast feeds and the Apple Podcasts directory, radio-browser
for radio, MusicBrainz, Deezer and iTunes when you fix music tags, and Google Drive only if you turn on sync.
Read the full [privacy policy](https://katergaris.github.io/Sintonia/privacy.html).

## How it is built

- Interface in plain JavaScript (`www/`), packaged with [Capacitor](https://capacitorjs.com)
- Native plugin in Java (`plugins/player`) with [Media3](https://developer.android.com/media/media3): playback,
  media session, downloads with WorkManager, music library from MediaStore
- APKs are built by GitHub Actions (`.github/workflows/android.yml`)

Try the interface in a browser (fake feeds and audio in `prove/dati`):

```sh
python3 -m http.server 8765 --bind 127.0.0.1   # from the project folder
# open http://127.0.0.1:8765/www/index.html
```

Automated browser tests use Playwright: `node prove/<name>.js` (see the comment at the top of each file).

## Contributing

Bug reports, ideas and translations are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md).
Translations live in `www/js/lingua.js` (one line per text, five columns).

## License

[MIT](LICENSE)
