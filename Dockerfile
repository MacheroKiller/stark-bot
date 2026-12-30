# Use the official Bun image with version 1.3.14
FROM oven/bun:1.3.14

# System fonts for Sharp/librsvg SVG text (bundled DejaVu also embedded in SVGs).
# fonts-noto-color-emoji: colour emojis in /q quote stickers (Roboto ships in assets/fonts).
# yt-dlp + ffmpeg: public Instagram/Facebook/YouTube/TikTok posts → /sticker.
RUN apt-get update \
  && apt-get install -y --no-install-recommends \
    fonts-dejavu-core fonts-noto-color-emoji fontconfig curl ca-certificates ffmpeg \
  && curl -fsSL https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_linux \
    -o /usr/local/bin/yt-dlp \
  && chmod a+rx /usr/local/bin/yt-dlp \
  && fc-cache -f \
  && rm -rf /var/lib/apt/lists/*

# Set the working directory inside the container
WORKDIR /app

# Copy project files
COPY . .

# Install dependencies
RUN bun install

# Pairing QR page, only served when QR_PAGE_TOKEN is set
EXPOSE 3000

# Start the application
CMD ["bun", "src/main.ts"]
