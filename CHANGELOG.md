# Changelog

Versioned releases are published on [GitHub Releases](https://github.com/perpetux/Sintonia/releases).
Every change on `main` also produces a test build ("latest build").

## Next version (in progress)
- Fix: after an audiobook or a radio (also started from the car), a late "finished" signal could mark the newly chosen episode as played
- Smaller, optimised app code (R8), as required by Google Play

## 1.2.3 (2026-12-12)
- Skip silence is gentler: only pauses longer than 350 ms are shortened and more of each pause is kept, so word endings are no longer clipped
- Home screen widgets (4×1 and 4×2): cover, title, skip back, play/pause, skip forward
- Android Auto: browse Queue, New, Downloaded, Podcasts, favourite radios and audiobooks, and play from the car
- Clearer voice (speech equaliser and gentle compression, also per podcast) and Even volume (compressor and limiter) for podcasts and audiobooks
- Search in all your episodes (titles, show notes and saved transcripts) before new podcasts; a transcript result starts playing at that point
- Transcripts from the feed (Podcasting 2.0: JSON, WebVTT, SRT, HTML): Transcript tab in the player that follows the audio, tap a line to jump, search in the text; saved on the phone
- Smart play: when the queue ends, Sintonia plays what you would choose (what you usually play after that podcast, at that time of day, your favourites; less of what you abandon). Until it has learnt enough it plays the next unplayed episode of the same podcast. The Queue shows what comes next and why

## 1.2.1 (2026-12-11)
- Audiobookshelf: sign in to your server (2.26+ tokens, renewed automatically), libraries, books with series and covers, streaming with chapters, progress and bookmarks synced both ways, downloads for offline listening, Phone / Audiobookshelf filter
- Audiobooks: chapters stored inside the files (M4B Nero and QuickTime chapters, MP3 ID3 chapters), shown as one chapter list with the seek bar on the current chapter
- Audiobooks: "Back to…" after jumping to another chapter or bookmark, "End of chapter" timer inside M4B files
- Audiobooks: add a single file, series with number, group the library by author or series, join / split books
- Audiobooks: cover from the internet (Apple audiobooks and ebooks catalogue) or from the phone
- Audiobooks: bookmarks with a note, a type (Favourite, Note, Quote, Revisit), 15-second nudge and filters
- Sleep timer: the volume fades out in the last 10 seconds
- New Audiobooks section, modelled on Voice: pick a folder (one book, every folder is a book, or folders are authors, with a suggestion), chapters from the files in natural order, cover from the folder or the file, library in grid or list with Current / Not started / Completed, search including chapters, player with chapters, speed and skip silence per book, bookmarks, auto rewind, hidden books
- Playlists, from the Queue: smart (podcasts, played state, release date, length, downloaded only, order) and manual (add from the episode menu); play all or add to the queue
- Long-press the app icon: Resume, Queue, favourite radio
- Themed icon on Android 13+
- Statistics in Other: listening time (also with the screen off), this week and month, last 7 days, time saved by speed and silences, by section, most played podcasts
- Podcasting 2.0: hosts and guests, "Support the podcast" links, season names and season dividers in the episode list
- Sleep timer: "End of chapter", and shake the phone to restart the timer (also right after it paused); option in Other → Player
- An episode you interrupt to play another one goes back to the top of the queue
- Search: with an empty search box you see your country's top podcasts, by category
- Other → Downloads → "Downloads with the app closed": opens Autostart (Xiaomi) and the battery settings, so downloads keep going when you swipe the app away
- Google Drive: a spinner shows while syncing (automatic rounds too); turning sync on shows progress until Google answers, and turns back off with the reason if it fails
- Play shows a spinner from the tap until the audio actually starts (episode rows, mini player, player)
- New-episode check can run every 15 or 30 minutes too (Other → Notifications), and skips feeds that haven't changed
- Cleaner status bar icon for playback, downloads and new-episode notifications

## 1.1.2 (2026-12-09)
- Google Drive sync: if Google's sign-in service fails with an internal error, Sintonia tries the classic Google sign-in instead
- Google Drive sync: error messages include Google's full explanation

## 1.1.1 (2026-12-09)
- Asks for the notification permission at the first download, so the progress notification shows on Android 13+
- Google Drive sync: turning it off forgets the Google account, so you can pick a different one when you turn it on again
- Google Drive sync: sign-in errors show Google's real error code instead of a generic "cancelled"

## 1.1.0 (2026-12-08)
- Music section modelled on Auxio: tabs you can hide and reorder, sorting with intelligent sorting, genres,
  fast scroll, shuffle button, the same menu everywhere, "play from…" rule
- Music Favourites grid with folders and sizes
- Real queue: drag to reorder, swipe to remove, shuffle that shows the real order; mini player button
- Album types, artist page by type, multiple artists per song, song properties and share
- Songs without a real album no longer form fake albums ("Music", "Audio"); each finds its own cover
- Tags and covers from MusicBrainz, Deezer and iTunes, even with messy file names
- Playback options: remember shuffle, rewind before skipping back, pause on repeat, play when headphones
  connect, ReplayGain
- Podcast position saved by the playback service: resumes exactly where you stopped
- Bottom bar and More page for each section; long press on Library to switch section
- Optional tips (Play Store) and Ko-fi link (GitHub build)

## 1.0.0
- First release on Google Play (closed testing): podcasts, radio, downloads, player, 5 languages
