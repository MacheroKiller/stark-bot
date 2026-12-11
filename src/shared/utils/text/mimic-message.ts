import { mimicVowels } from "./mimic-vowels";

const MENTION_TOKEN = /@\d+/g;

/** User part WhatsApp matches against `@` in the message body. */
function mentionUser(jid: string): string {
  const user = jid.split("@")[0]?.replace(/:\d+$/, "") ?? "";
  return user;
}

/**
 * Mimics vowels and keeps `@` mentions as real tags.
 * Incoming text may show a phone number while `mentionedJid` is a LID.
 */
export function mimicMessage(
  text: string,
  mentionedJids: readonly string[] = [],
): { text: string; mentions: string[] } {
  const mentions = mentionedJids.filter((jid) => mentionUser(jid).length > 0);
  const unused = [...mentions];
  const matches = [...text.matchAll(MENTION_TOKEN)];
  const byIndex = new Map<number, string>();

  matches.forEach((match, index) => {
    const user = match[0].slice(1);
    const found = unused.findIndex((jid) => mentionUser(jid) === user);
    if (found < 0) return;
    byIndex.set(index, unused[found]!);
    unused.splice(found, 1);
  });

  matches.forEach((_, index) => {
    if (byIndex.has(index) || unused.length === 0) return;
    byIndex.set(index, unused.shift()!);
  });

  let index = 0;
  const aligned = text.replace(MENTION_TOKEN, (token) => {
    const jid = byIndex.get(index);
    index += 1;
    if (!jid) return token;
    return `@${mentionUser(jid)}`;
  });

  const used = matches.flatMap((_, tokenIndex) => {
    const jid = byIndex.get(tokenIndex);
    return jid ? [jid] : [];
  });

  return {
    text: mimicVowels(aligned),
    mentions: used,
  };
}
