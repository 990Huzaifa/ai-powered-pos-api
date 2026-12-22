export type ReplyLanguage = 'ur' | 'roman_ur' | 'en';

const ROMAN_URDU =
  /\b(kya|hai|hain|ho|hun|hoon|mujhe|mera|meri|mere|chahiye|chaiye|kitna|kitne|kitni|dikhao|dikha|bhejo|bhej|karo|krdo|kardo|theek|thik|acha|achha|haan|han|nahi|nahin|bhai|yaar|wala|wali|ka|ki|ke|ko|se|mein|main|aap|ap|batao|bata|order\s*kar|kitne\s*ka|kitni\s*ki)\b/i;

const AMBIGUOUS =
  /^(hi|hello|hey|menu|ok|okay|yes|no|done|confirm|cancel|pickup|delivery|cod|online|thanks|thank you|\d+(\s+[a-z0-9-]+)?)$/i;

export function detectReplyLanguage(text: string | null | undefined): ReplyLanguage | null {
  const value = (text ?? '').trim();
  if (!value) return null;
  if (/[\u0600-\u06FF]/.test(value)) return 'ur';
  if (ROMAN_URDU.test(value)) return 'roman_ur';
  if (AMBIGUOUS.test(value)) return null;
  if (/[a-z]/i.test(value)) return 'en';
  return null;
}

export function resolveReplyLanguage(
  current?: string | null,
  previous?: string | null,
): ReplyLanguage {
  return detectReplyLanguage(current) ?? detectReplyLanguage(previous) ?? 'roman_ur';
}

export function languageInstruction(language: ReplyLanguage): string {
  if (language === 'ur') {
    return 'Reply only in Urdu script. Do not switch to English or Roman Urdu.';
  }
  if (language === 'en') {
    return 'Reply only in English. Do not switch to Urdu or Roman Urdu.';
  }
  return 'Reply only in Roman Urdu, Urdu written in English letters. Do not switch to English or Urdu script.';
}

export function replyMatchesLanguage(reply: string, language: ReplyLanguage): boolean {
  const text = reply.trim();
  if (!text) return false;
  const hasUrdu = /[\u0600-\u06FF]/.test(text);
  if (language === 'ur') return hasUrdu;
  if (hasUrdu) return false;
  if (language === 'en') return true;
  return ROMAN_URDU.test(text) || /\b(ya|aur|phir|ab|ye|yeh|woh|apna|booking|screenshot)\b/i.test(text);
}
