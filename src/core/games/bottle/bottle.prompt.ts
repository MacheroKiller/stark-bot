export type BottlePromptLabels = {
  /** Display label for player A (e.g. @phone without suffix). */
  labelA: string;
  labelB: string;
};

/**
 * Builds the LLM prompt for one spin. `avoidKeys` are previous normalized
 * questions (or short snippets) so the model avoids repeats.
 */
export function buildBottlePrompt(
  labels: BottlePromptLabels,
  avoidKeys: readonly string[],
  opts?: { retryBecauseDuplicate?: boolean; samePairAgain?: boolean },
): string {
  const avoidBlock =
    avoidKeys.length === 0
      ? "(ninguna todavía)"
      : avoidKeys
          .slice(-25)
          .map((k, i) => `${i + 1}. ${k}`)
          .join("\n");

  const retryLine = opts?.retryBecauseDuplicate
    ? "IMPORTANTE: la última respuesta se parecía demasiado a una ya usada. Inventá otra COMPLETAMENTE distinta.\n"
    : "";

  const samePairLine = opts?.samePairAgain
    ? "Es la MISMA pareja de antes: inventá otra pregunta/reto distinto, no repitas la idea.\n"
    : "";

  return [
    "Sos el maestro de ceremonias de un juego de la botella por WhatsApp entre amigos adultos que NO están juntos en persona (cada uno en su casa / ciudad).",
    "Generá UNA sola línea de juego en español rioplatense (tono \"vos\"): pregunta incómoda, confesión, \"qué harías si…\", o un reto que se pueda cumplir por chat (texto, audio, foto inocente, votación).",
    "Variá el tipo: a veces VERDAD / pregunta incómoda, a veces RETO por WhatsApp. No hagas solo un tipo.",
    "La situación DEBE involucrar a las dos personas (A y B).",
    "Tono picante-suave e incómodo (crushs, celos, secretos, opiniones, ligues, \"preferís…\"). Nada explícito sexual, nada de actos físicos en persona, nada ilegal, nada con menores, nada de violencia.",
    "Respondé SOLO con el texto (1 a 3 líneas). Sin comillas, sin prefacio, sin etiquetar \"Verdad:\" / \"Reto:\".",
    "Usá exactamente estos nombres en el texto: " +
      `A = ${labels.labelA}, B = ${labels.labelB}.`,
    "",
    samePairLine +
      retryLine +
      "Preguntas/retos YA USADOS (no los repitas ni parafrasees):",
    avoidBlock,
  ].join("\n");
}
