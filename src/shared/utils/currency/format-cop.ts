const COP_FORMATTER = new Intl.NumberFormat("es-CO", {
  style: "currency",
  currency: "COP",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

/**
 * Formats a money amount as Colombian pesos, the same idea as
 * Angular's currency pipe with `COP`.
 */
export function formatCopCurrency(amount: number): string {
  const value = Number.isFinite(amount) ? amount : 0;
  return COP_FORMATTER.format(value).replace(/[\u00a0\u202f]/g, " ");
}
