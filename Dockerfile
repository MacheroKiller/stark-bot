# Use the official Bun image with version 1.3.14
FROM oven/bun:1.3.14

# System fonts for Sharp/librsvg SVG text (bundled DejaVu also embedded in SVGs).
RUN apt-get update \
  && apt-get install -y --no-install-recommends fonts-dejavu-core fontconfig \
  && fc-cache -f \
  && rm -rf /var/lib/apt/lists/*

# Set the working directory inside the container
WORKDIR /app

# Copy project files
COPY . .

# Install dependencies
RUN bun install

# Start the application
CMD ["bun", "src/main.ts"]
