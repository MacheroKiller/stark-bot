export type BjParseResult =
  | { ok: true; kind: "bet"; amount: number }
  | { ok: true; kind: "hit" }
  | { ok: true; kind: "stand" }
  | { ok: false; error: string };

export function parseBjCommand(message: string): BjParseResult {
  const parts = message.trim().split(/\s+/);
  const action = parts[1]?.toLowerCase();

  if (!action || parts.length > 2) {
    return { ok: false, error: "formato inválido." };
  }

  if (action === "hit") return { ok: true, kind: "hit" };
  if (action === "stand") return { ok: true, kind: "stand" };

  if (!/^\d+$/.test(action)) {
    return { ok: false, error: "usa `/bj <amount>`, `/bj hit` o `/bj stand`." };
  }

  const amount = Number(action);
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    return { ok: false, error: "el monto debe ser un entero mayor que 0." };
  }

  return { ok: true, kind: "bet", amount };
}
