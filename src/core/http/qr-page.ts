import type { PairingSnapshot } from "../whatsapp/pairing-state";

/** Seconds between reloads while the bot is not linked. */
export const QR_PAGE_REFRESH_SECONDS = 5;

const STYLE = `
  body {
    margin: 0;
    min-height: 100vh;
    display: flex;
    align-items: center;
    justify-content: center;
    font-family: system-ui, -apple-system, sans-serif;
    background: #111b21;
    color: #e9edef;
    text-align: center;
  }
  main { padding: 2rem; max-width: 22rem; }
  .qr { background: #fff; padding: 1rem; border-radius: 0.75rem; }
  .qr svg { display: block; width: 100%; height: auto; }
  p { line-height: 1.4; }
  small { color: #8696a0; }
`;

/**
 * HTML for `/qr`. `svg` is the rendered QR (only used while status is "qr").
 * Static markup only: no scripts, the page reloads itself with a meta tag.
 */
export function renderQrPage(snapshot: PairingSnapshot, svg?: string): string {
  const linked = snapshot.status === "connected";
  const refresh = linked
    ? ""
    : `<meta http-equiv="refresh" content="${QR_PAGE_REFRESH_SECONDS}">`;

  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
${refresh}
<title>Stark Bot · Vincular WhatsApp</title>
<style>${STYLE}</style>
</head>
<body>
<main>
${body(snapshot, svg)}
</main>
</body>
</html>`;
}

function body(snapshot: PairingSnapshot, svg?: string): string {
  if (snapshot.status === "connected") {
    return `<h1>✅ Conectado</h1>
<p>El bot ya está vinculado a WhatsApp. No hace falta escanear nada.</p>`;
  }

  if (snapshot.status === "qr" && svg) {
    return `<h1>📱 Escaneá el QR</h1>
<p>WhatsApp → <b>Dispositivos vinculados</b> → <b>Vincular un dispositivo</b>.</p>
<div class="qr">${svg}</div>
<p><small>El código cambia cada ~20 s; la página se actualiza sola.</small></p>`;
  }

  return `<h1>⏳ Esperando el QR…</h1>
<p>El bot se está conectando. La página se actualiza sola.</p>`;
}
