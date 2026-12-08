# Contributing to Sintonia

Thank you for helping! Sintonia is a free, open source Android app for podcasts, radio and music.

## Reporting a bug
Open an [issue](https://github.com/katergaris/Sintonia/issues/new/choose) and include the version shown in
More → Sintonia → Version, your phone and Android version, and the steps to reproduce. For podcast problems,
the feed address helps a lot.

## Ideas
Feature requests are welcome. Sintonia's rules: everything free for everyone, no ads, no account, data on the
phone, and an interface with labels and actions rather than explanations.

## Translations
All texts are in `www/js/lingua.js`, one line per text with five columns separated by `|`:
Italian (the key) | English | Spanish | French | German. To fix a translation, edit the right column and open a
pull request. To add a language, open an issue first.

## Code
- Interface: plain JavaScript in `www/js/` (no framework, no bundler), styles in `www/css/app.css`
- Native: Java in `plugins/player/` (Media3, WorkManager, MediaStore)
- Every new interface text goes through `T('Italian text')` with its line in `lingua.js`
- Colors use the CSS variables, so the dark theme keeps working
- Run the interface in a browser: `python3 -m http.server 8765 --bind 127.0.0.1`, then open `/www/index.html`
- Browser tests with Playwright: `node prove/<name>.js` (see the comment at the top of each file)
- APKs are built by GitHub Actions on every push to `main`

## Code of conduct
Be kind and constructive. See [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).
