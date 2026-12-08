/**
 * Outbound-message abuse filter — FRONTEND MIRROR.
 *
 * Keep in sync with `server/src/shared/utils/content-filter.ts` (the authoritative
 * gate). This client copy gives an instant pre-send warning; the server still
 * enforces, so a modified client can't bypass it.
 *
 * @module lib/utils/content-filter
 */

const LEET_MAP: Record<string, string> = {
  '@': 'a',
  '4': 'a',
  '8': 'b',
  '(': 'c',
  '3': 'e',
  '6': 'g',
  '1': 'i',
  '!': 'i',
  '|': 'i',
  '0': 'o',
  '5': 's',
  $: 's',
  '7': 't',
  '+': 't',
};

// Keep in sync with the server. "retard" intentionally excluded (retardant /
// retardation are legit); short abbreviations match standalone-only.
const ABUSE_WORDS: string[] = [
  'fuck',
  'motherfuck',
  'cunt',
  'bitch',
  'bastard',
  'dickhead',
  'asshole',
  'shithead',
  'faggot',
  'nigger',
  'nigga',
  'whore',
  'slut',
  'rape',
  'raping',
  'rapist',
];

const ABUSE_EXACT: string[] = ['kys', 'kill yourself'];

const ABUSE_REGEX = new RegExp(
  `\\b(?:${ABUSE_WORDS.join('|')})\\w*` +
    `|\\b(?:${ABUSE_EXACT.map((p) => p.replace(/\s+/g, '\\s+')).join('|')})\\b`,
  'i'
);

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[@48(3619!|05$7+]/g, (ch) => LEET_MAP[ch] ?? ch)
    .replace(/(.)\1{2,}/g, '$1')
    .replace(/[^a-z0-9\s]/g, ' ');
}

/** True if the text contains clearly-abusive language (matches the server rule). */
export function containsAbuse(text: string | null | undefined): boolean {
  if (!text || !text.trim()) return false;
  return ABUSE_REGEX.test(normalize(text));
}
