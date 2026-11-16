import type { Message } from './types';
import { splitSessions } from './stats';
import { aliasText, maskPII, type AliasMap } from './mask';

export const MAX_EXCERPT_CHARS = 45_000;
export const SEGMENTS = 12;
const MAX_MSG_CHARS = 150;
const MAX_SESSION_MSGS = 40;

/** 같은 입력이면 같은 결과가 나오는 간단한 난수 (LCG) */
function makeRandom(seed: number) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const pad = (n: number) => String(n).padStart(2, '0');

export function renderLine(m: Message, alias: AliasMap): string {
  const d = new Date(m.ts);
  let text = m.text.replace(/\s*\n\s*/g, ' / ');
  if (text.length > MAX_MSG_CHARS) text = text.slice(0, MAX_MSG_CHARS) + '…';
  text = maskPII(aliasText(text, alias));
  const who = alias.get(m.speaker) ?? '?';
  return `[${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}] ${who}: ${text}`;
}

function renderSession(session: Message[], alias: AliasMap): string[] {
  return session
    .filter((m) => m.type === 'text')
    .slice(0, MAX_SESSION_MSGS)
    .map((m) => renderLine(m, alias));
}

export function monthLabel(ts: number) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

/**
 * LLM 에 보낼 발췌본을 만든다.
 * @param msgs 기간으로 거른 시간순 메시지 (system 제외)
 */
export function buildExcerpts(msgs: Message[], alias: AliasMap, maxChars = MAX_EXCERPT_CHARS): string {
  const textMsgs = msgs.filter((m) => m.type === 'text');
  if (textMsgs.length === 0) return '';

  // 1) 전부 들어가면 전부 보낸다 (월별 머리말)
  {
    const out: string[] = [];
    let curMonth = '';
    for (const m of textMsgs) {
      const ml = monthLabel(m.ts);
      if (ml !== curMonth) {
        curMonth = ml;
        out.push(`## ${ml}`);
      }
      out.push(renderLine(m, alias));
    }
    const all = out.join('\n');
    if (all.length <= maxChars) return all;
  }

  // 2) 세션 → 12구간 → 구간마다 세션 고르기
  const sessions = splitSessions(msgs).filter((s) => s.some((m) => m.type === 'text'));
  const start = msgs[0].ts;
  const end = msgs[msgs.length - 1].ts;
  const span = Math.max(1, end - start + 1);
  const buckets: Message[][][] = Array.from({ length: SEGMENTS }, () => []);
  for (const s of sessions) {
    const idx = Math.min(SEGMENTS - 1, Math.floor(((s[0].ts - start) / span) * SEGMENTS));
    buckets[idx].push(s);
  }

  let result = '';
  for (const perSeg of [3, 2, 1]) {
    const rand = makeRandom(msgs.length);
    const blocks: string[] = [];
    buckets.forEach((bucket, i) => {
      if (bucket.length === 0) return;
      const textCount = (s: Message[]) => s.filter((m) => m.type === 'text').length;
      const biggest = bucket.reduce((best, s) => (textCount(s) > textCount(best) ? s : best), bucket[0]);
      const rest = bucket.filter((s) => s !== biggest);
      const picked = [biggest];
      while (picked.length < perSeg && rest.length > 0) {
        picked.push(rest.splice(Math.floor(rand() * rest.length), 1)[0]);
      }
      picked.sort((a, b) => a[0].ts - b[0].ts);
      const lines = [`## ${monthLabel(bucket[0][0].ts)} (구간 ${i + 1}/${SEGMENTS})`];
      for (const s of picked) {
        lines.push(...renderSession(s, alias), '');
      }
      blocks.push(lines.join('\n').trimEnd());
    });
    result = blocks.join('\n\n');
    if (result.length <= maxChars) return result;
  }

  // 3) 그래도 길면 줄 단위로 자른다
  const lines = result.split('\n');
  const out: string[] = [];
  let len = 0;
  for (const l of lines) {
    if (len + l.length + 1 > maxChars) break;
    out.push(l);
    len += l.length + 1;
  }
  return out.join('\n');
}
