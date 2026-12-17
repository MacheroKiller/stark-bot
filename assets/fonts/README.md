# Bundled fonts

Fonts committed here so rendering looks the same locally, in CI and in Docker,
without depending on what the host has installed.

| File | Used by | Source | License |
|---|---|---|---|
| `DejaVuSans.ttf`, `DejaVuSans-Bold.ttf` | Casino SVGs; wide Unicode fallback in quote stickers | [DejaVu Fonts](https://dejavu-fonts.github.io/) | Bitstream Vera / DejaVu (free) |
| `Roboto-Regular.ttf`, `Roboto-Bold.ttf`, `Roboto-Italic.ttf`, `Roboto-BoldItalic.ttf` | Quote stickers (`/q`) body text and names | [googlefonts/roboto-2](https://github.com/googlefonts/roboto-2) `src/hinted/` | Apache 2.0 — [`licenses/Roboto-LICENSE.txt`](licenses/Roboto-LICENSE.txt) |
| `RobotoMono-Regular.ttf` | Quote stickers: ```` ```monospace``` ```` text | [googlefonts/RobotoMono](https://github.com/googlefonts/RobotoMono) `fonts/ttf/` | SIL OFL 1.1 — [`licenses/RobotoMono-OFL.txt`](licenses/RobotoMono-OFL.txt) |

## Colour emoji (not committed)

Noto Color Emoji is 10–25 MB, so it is **not** in the repository. The quote
renderer (`src/core/quote/quote.fonts.ts`) looks for it in this order:

1. `assets/fonts/NotoColorEmoji.ttf` (optional, drop it here yourself)
2. System locations: Debian/Ubuntu `/usr/share/fonts/truetype/noto/`, Arch
   `/usr/share/fonts/noto/`, Fedora, Alpine, macOS Apple Color Emoji.

The Docker image installs it with `apt-get install fonts-noto-color-emoji`.
Locally: `sudo apt install fonts-noto-color-emoji` (Debian/Ubuntu),
`sudo pacman -S noto-fonts-emoji` (Arch), `brew install --cask font-noto-color-emoji`
(macOS) — or copy `NotoColorEmoji.ttf` from
[google/fonts `ofl/notocoloremoji`](https://github.com/google/fonts/tree/main/ofl/notocoloremoji)
(SIL OFL 1.1) into this folder. Without any emoji font, emojis render as
monochrome glyphs and the bot logs a warning once.
