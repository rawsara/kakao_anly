/**
 * LLM 으로 보내는 발췌본에만 쓰는 개인정보 가리기와 이름 별칭 처리.
 * 화면용 통계는 원문으로 계산한다.
 */

const RULES: [RegExp, string][] = [
  [/https?:\/\/\S+/g, '[링크]'],
  [/[\w.+-]+@[\w-]+\.[\w.]+/g, '[이메일]'],
  [/\d{6}[-\s]?[1-4]\d{6}/g, '[주민번호]'],
  [/01[016789][-\s.]?\d{3,4}[-\s.]?\d{4}/g, '[전화번호]'],
  [/\d[\d-]{9,}\d/g, '[번호]'],
];

export function maskPII(text: string): string {
  let out = text;
  for (const [re, rep] of RULES) out = out.replace(re, rep);
  return out;
}

export type AliasMap = Map<string, string>;

/** 참여자 이름 → P1, P2 … (메시지 많은 순으로 넘길 것) */
export function buildAliasMap(names: string[]): AliasMap {
  return new Map(names.map((n, i) => [n, `P${i + 1}`]));
}

function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** 본문 안에 나온 참여자 이름을 별칭으로 바꾼다 (2글자 이상, 긴 이름부터) */
export function aliasText(text: string, map: AliasMap): string {
  const names = [...map.keys()].filter((n) => n.length >= 2).sort((a, b) => b.length - a.length);
  if (names.length === 0) return text;
  const re = new RegExp(names.map(escapeRe).join('|'), 'g');
  return text.replace(re, (m) => map.get(m) ?? m);
}

/** 마지막 글자의 받침: 'none' | 'rieul'(ㄹ) | 'other' */
function finalConsonant(word: string): 'none' | 'rieul' | 'other' {
  const ch = word.trim().slice(-1);
  const code = ch.charCodeAt(0) - 0xac00;
  if (code >= 0 && code <= 11171) {
    const jong = code % 28;
    if (jong === 0) return 'none';
    return jong === 8 ? 'rieul' : 'other';
  }
  // 숫자는 읽는 소리 기준 (0 영, 1 일, 3 삼, 6 육, 7 칠, 8 팔)
  if (/[0136781]$/.test(ch)) return /[178]$/.test(ch) ? 'rieul' : 'other';
  // 영문 등은 받침 없음으로 본다 (참여자 A → 참여자 A는)
  return 'none';
}

/** 받침 유무에 맞춰 조사를 고른다. [받침 있을 때, 없을 때] */
const PARTICLES: [string, string][] = [
  ['이에요', '예요'],
  ['이랑', '랑'],
  ['이야', '야'],
  ['은', '는'],
  ['이', '가'],
  ['을', '를'],
  ['과', '와'],
  ['아', '야'],
];
const PARTICLE_RE = new RegExp(
  // 조사 뒤에 한글이 바로 이어지면(예: P1이고) 조사로 보지 않는다
  `\\bP(\\d+)(?:(${['으로', '로', ...PARTICLES.flat()].sort((a, b) => b.length - a.length).join('|')})(?![가-힣]))?(?![A-Za-z0-9])`,
  'g',
);

/** LLM 결과의 P1, P2 … 를 화면용 이름으로 되돌리고, 뒤에 붙은 조사를 이름에 맞게 고친다 */
export function unaliasText(text: string, displayByAlias: Map<string, string>): string {
  return text.replace(PARTICLE_RE, (whole, num: string, particle: string | undefined) => {
    const name = displayByAlias.get('P' + num);
    if (!name) return whole;
    if (!particle) return name;
    const fc = finalConsonant(name);
    if (particle === '으로' || particle === '로') return name + (fc === 'other' ? '으로' : '로');
    const pair = PARTICLES.find(([a, b]) => a === particle || b === particle);
    if (!pair) return name + particle;
    return name + (fc === 'none' ? pair[1] : pair[0]);
  });
}

/** 익명 표시용 이름: 참여자 A, B, … Z, AA … */
export function anonymousName(index: number): string {
  let n = index;
  let s = '';
  do {
    s = String.fromCharCode(65 + (n % 26)) + s;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return `참여자 ${s}`;
}
