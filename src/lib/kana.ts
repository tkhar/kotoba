const ROMAJI_MAP: Record<string, string> = {
  kya: 'きゃ', kyu: 'きゅ', kyo: 'きょ',
  sha: 'しゃ', shu: 'しゅ', sho: 'しょ',
  cha: 'ちゃ', chu: 'ちゅ', cho: 'ちょ',
  nya: 'にゃ', nyu: 'にゅ', nyo: 'にょ',
  hya: 'ひゃ', hyu: 'ひゅ', hyo: 'ひょ',
  mya: 'みゃ', myu: 'みゅ', myo: 'みょ',
  rya: 'りゃ', ryu: 'りゅ', ryo: 'りょ',
  gya: 'ぎゃ', gyu: 'ぎゅ', gyo: 'ぎょ',
  ja: 'じゃ', ju: 'じゅ', jo: 'じょ',
  jya: 'じゃ', jyu: 'じゅ', jyo: 'じょ',
  bya: 'びゃ', byu: 'びゅ', byo: 'びょ',
  pya: 'ぴゃ', pyu: 'ぴゅ', pyo: 'ぴょ',
  shi: 'し', chi: 'ち', tsu: 'つ', fu: 'ふ',
  ka: 'か', ki: 'き', ku: 'く', ke: 'け', ko: 'こ',
  sa: 'さ', si: 'し', su: 'す', se: 'せ', so: 'そ',
  ta: 'た', ti: 'ち', tu: 'つ', te: 'て', to: 'と',
  na: 'な', ni: 'に', nu: 'ぬ', ne: 'ね', no: 'の',
  ha: 'は', hi: 'ひ', hu: 'ふ', he: 'へ', ho: 'ほ',
  ma: 'ま', mi: 'み', mu: 'む', me: 'め', mo: 'も',
  ya: 'や', yu: 'ゆ', yo: 'よ',
  ra: 'ら', ri: 'り', ru: 'る', re: 'れ', ro: 'ろ',
  wa: 'わ', wo: 'を',
  ga: 'が', gi: 'ぎ', gu: 'ぐ', ge: 'げ', go: 'ご',
  za: 'ざ', zi: 'じ', ji: 'じ', zu: 'ず', ze: 'ぜ', zo: 'ぞ',
  da: 'だ', di: 'ぢ', du: 'づ', de: 'で', do: 'ど',
  ba: 'ば', bi: 'び', bu: 'ぶ', be: 'べ', bo: 'ぼ',
  pa: 'ぱ', pi: 'ぴ', pu: 'ぷ', pe: 'ぺ', po: 'ぽ',
  a: 'あ', i: 'い', u: 'う', e: 'え', o: 'お',
  nn: 'ん', "n'": 'ん',
};

const VOWELS = new Set(['a', 'i', 'u', 'e', 'o']);

export function romajiToHiragana(raw: string): string {
  const input = raw.trim().toLowerCase();
  let out = '';
  let i = 0;

  while (i < input.length) {
    const ch = input[i];

    // Pass through existing Japanese characters
    if (/[\u3040-\u309F\u30A0-\u30FF]/.test(ch)) {
      out += ch;
      i += 1;
      continue;
    }

    // Handle double consonant -> small tsu (っ)
    if (
      i + 1 < input.length &&
      ch === input[i + 1] &&
      /[bcdfghjklmpqrstvwxyz]/.test(ch) &&
      ch !== 'n'
    ) {
      out += 'っ';
      i += 1;
      continue;
    }

    // Check 3-char, 2-char, 1-char sequences
    const sub3 = input.slice(i, i + 3);
    if (ROMAJI_MAP[sub3]) {
      out += ROMAJI_MAP[sub3];
      i += 3;
      continue;
    }

    const sub2 = input.slice(i, i + 2);
    if (ROMAJI_MAP[sub2]) {
      out += ROMAJI_MAP[sub2];
      i += 2;
      continue;
    }

    // Single 'n' followed by consonant (not y) or end of string -> ん
    if (
      ch === 'n' &&
      (i + 1 === input.length || (!VOWELS.has(input[i + 1]) && input[i + 1] !== 'y'))
    ) {
      out += 'ん';
      i += 1;
      continue;
    }

    if (ROMAJI_MAP[ch]) {
      out += ROMAJI_MAP[ch];
      i += 1;
      continue;
    }

    if (ch === '-' || ch === 'ー') {
      out += 'ー';
      i += 1;
      continue;
    }

    if (!/\s/.test(ch)) {
      out += ch;
    }
    i += 1;
  }

  return out;
}
