const LOWER_VOWELS = /[aeiouáéíóúü]/g;
const UPPER_VOWELS = /[AEIOUÁÉÍÓÚÜ]/g;

/** Replace vowels with i/I (hola → hili). */
export function mimicVowels(text: string): string {
  return text
    .replace(UPPER_VOWELS, "I")
    .replace(LOWER_VOWELS, "i");
}
