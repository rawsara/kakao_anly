import type { ChatStats, CountItem, Message, SpeakerStats } from './types';

export const SESSION_GAP_MIN = 60;
export const INITIATION_GAP_HOURS = 4;
export const REPLY_MAX_HOURS = 12;
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

export const STOPWORDS = new Set(
  (
    '그리고 근데 그런데 그래서 진짜 너무 그냥 이거 저거 그거 이건 그건 저건 나도 너도 내가 니가 네가 우리 ' +
    '오늘 지금 이제 아니 아니야 그럼 그래 일단 약간 많이 조금 정말 완전 혹시 그게 이게 저게 ' +
    '하는 하고 해서 했어 했는데 하면 해도 있어 있는 없어 없는 같아 같은 그렇게 이렇게 저렇게 ' +
    '이따 아까 다시 계속 뭔가 무슨 어떻게 어디 언제 이런 그런 저런 거의 아마 사실 보통'
  ).split(/\s+/),
);

export const AFFECTION_WORDS = [
  '사랑해', '좋아해', '보고싶', '보고 싶', '잘자', '잘 자', '굿나잇', '고마워', '미안해',
  '귀여워', '예뻐', '멋있', '최고', '자기야', '여보', '❤', '♥', '😍', '🥰', '😘',
];

const EMOJI = /\p{Extended_Pictographic}/gu;
const MASK_TOKEN = /^\[(전화번호|주민번호|이메일|링크|번호)\]$/;

export function dayKey(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function monthKey(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function startOfDay(ts: number): number {
  const d = new Date(ts);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/** 텍스트를 단어로 나눈다 (형태소 분석 없이) */
export function tokenize(text: string): string[] {
  const out: string[] = [];
  for (const raw of text.split(/\s+/)) {
    const w = raw.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
    if (w.length < 2) continue;
    if (/^\d+$/.test(w)) continue;
    if (/^[ㅋㅎㅠㅜㄷㅇㄱ]+$/.test(w)) continue;
    if (MASK_TOKEN.test(raw)) continue;
    if (STOPWORDS.has(w)) continue;
    out.push(w);
  }
  return out;
}

function topN(map: Map<string, number>, n: number): CountItem[] {
  return [...map.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, n)
    .map(([key, count]) => ({ key, count }));
}

function inc(map: Map<string, number>, key: string, by = 1) {
  map.set(key, (map.get(key) ?? 0) + by);
}

function median(arr: number[]): number | null {
  if (arr.length === 0) return null;
  const s = [...arr].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

export function hasAffection(text: string): boolean {
  return AFFECTION_WORDS.some((w) => text.includes(w));
}

/** system 메시지를 빼고 기간으로 거른다 */
export function filterMessages(messages: Message[], from: number, to: number): Message[] {
  return messages.filter((m) => m.type !== 'system' && m.ts >= from && m.ts <= to);
}

/** 세션(대화 묶음)으로 나눈다. 메시지 인덱스 배열의 배열 */
export function splitSessions(msgs: Message[]): Message[][] {
  const sessions: Message[][] = [];
  let cur: Message[] = [];
  for (let i = 0; i < msgs.length; i++) {
    if (i > 0 && msgs[i].ts - msgs[i - 1].ts >= SESSION_GAP_MIN * MIN) {
      sessions.push(cur);
      cur = [];
    }
    cur.push(msgs[i]);
  }
  if (cur.length) sessions.push(cur);
  return sessions;
}

interface Acc {
  messages: number;
  chars: number;
  textCount: number;
  initiations: number;
  replies: number[];
  questions: number;
  laughs: number;
  cries: number;
  photos: number;
  emoticons: number;
  links: number;
  lateNight: number;
  longestStreak: number;
  lastWordCount: number;
  words: Map<string, number>;
  affectionWords: number;
}

const newAcc = (): Acc => ({
  messages: 0, chars: 0, textCount: 0, initiations: 0, replies: [], questions: 0, laughs: 0, cries: 0,
  photos: 0, emoticons: 0, links: 0, lateNight: 0, longestStreak: 0, lastWordCount: 0,
  words: new Map(), affectionWords: 0,
});

/**
 * @param messages 이미 filterMessages 로 거른, 시간순 메시지
 */
export function computeStats(messages: Message[], from: number, to: number): ChatStats {
  const msgs = messages;
  const acc = new Map<string, Acc>();
  const get = (name: string) => {
    let a = acc.get(name);
    if (!a) acc.set(name, (a = newAcc()));
    return a;
  };

  const heatmap = Array.from({ length: 7 }, () => new Array<number>(24).fill(0));
  const days = new Map<string, number>();
  const months = new Map<string, number>();
  const words = new Map<string, number>();
  const emojis = new Map<string, number>();

  let streakSpeaker = '';
  let streak = 0;

  for (let i = 0; i < msgs.length; i++) {
    const m = msgs[i];
    const prev = i > 0 ? msgs[i - 1] : null;
    const a = get(m.speaker);
    const d = new Date(m.ts);

    a.messages++;
    heatmap[d.getDay()][d.getHours()]++;
    inc(days, dayKey(m.ts));
    inc(months, monthKey(m.ts));
    if (d.getHours() < 5) a.lateNight++;

    // 선톡
    if (!prev || m.ts - prev.ts >= INITIATION_GAP_HOURS * HOUR) a.initiations++;
    // 답장 시간
    if (prev && prev.speaker !== m.speaker && m.ts - prev.ts < REPLY_MAX_HOURS * HOUR) {
      a.replies.push((m.ts - prev.ts) / MIN);
    }
    // 연속톡 (세션이 바뀌면 끊는다)
    const newSession = !prev || m.ts - prev.ts >= SESSION_GAP_MIN * MIN;
    if (m.speaker === streakSpeaker && !newSession) streak++;
    else {
      streakSpeaker = m.speaker;
      streak = 1;
    }
    if (streak > a.longestStreak) a.longestStreak = streak;

    if (m.type === 'photo') a.photos++;
    else if (m.type === 'emoticon') a.emoticons++;
    else if (m.type === 'link') a.links++;
    else if (m.type === 'text') {
      const t = m.text;
      a.textCount++;
      a.chars += t.length;
      if (/[?？]/.test(t)) a.questions++;
      if (/[ㅋㅎ]{2,}/.test(t)) a.laughs++;
      if (/[ㅠㅜ]{2,}/.test(t)) a.cries++;
      if (hasAffection(t)) a.affectionWords++;
      for (const w of tokenize(t)) {
        inc(words, w);
        inc(a.words, w);
      }
      for (const e of t.match(EMOJI) ?? []) inc(emojis, e);
    }
  }

  // 세션
  const sessions = splitSessions(msgs);
  for (const s of sessions) get(s[s.length - 1].speaker).lastWordCount++;

  // 기간
  const totalDays = Math.max(1, Math.round((startOfDay(to) - startOfDay(from)) / DAY) + 1);

  // 월별 (빈 달 0)
  const byMonth: { month: string; count: number }[] = [];
  {
    const s = new Date(from);
    const e = new Date(to);
    let y = s.getFullYear();
    let mo = s.getMonth();
    while (y < e.getFullYear() || (y === e.getFullYear() && mo <= e.getMonth())) {
      const key = `${y}-${String(mo + 1).padStart(2, '0')}`;
      byMonth.push({ month: key, count: months.get(key) ?? 0 });
      mo++;
      if (mo > 11) {
        mo = 0;
        y++;
      }
      if (byMonth.length > 600) break;
    }
  }

  // 피크
  let peakHour = 0;
  let peakWeekday = 0;
  {
    const hourSum = new Array(24).fill(0);
    const daySum = new Array(7).fill(0);
    heatmap.forEach((row, wd) =>
      row.forEach((v, h) => {
        hourSum[h] += v;
        daySum[wd] += v;
      }),
    );
    peakHour = hourSum.indexOf(Math.max(...hourSum));
    peakWeekday = daySum.indexOf(Math.max(...daySum));
  }

  let busiestDay: ChatStats['busiestDay'] = null;
  for (const [date, count] of days) {
    if (!busiestDay || count > busiestDay.count) busiestDay = { date, count };
  }

  let longestSilenceDays = 0;
  {
    const sortedDays = [...days.keys()].sort();
    for (let i = 1; i < sortedDays.length; i++) {
      const [y1, m1, d1] = sortedDays[i - 1].split('-').map(Number);
      const [y2, m2, d2] = sortedDays[i].split('-').map(Number);
      const gap = Math.round((new Date(y2, m2 - 1, d2).getTime() - new Date(y1, m1 - 1, d1).getTime()) / DAY) - 1;
      if (gap > longestSilenceDays) longestSilenceDays = gap;
    }
  }

  const total = msgs.length;
  const speakers: SpeakerStats[] = [...acc.entries()]
    .map(([name, a]) => {
      const med = median(a.replies);
      return {
        name,
        messages: a.messages,
        share: total ? a.messages / total : 0,
        chars: a.chars,
        avgLength: a.textCount ? Math.round((a.chars / a.textCount) * 10) / 10 : 0,
        initiations: a.initiations,
        medianReplyMin: med === null ? null : Math.round(med * 10) / 10,
        questions: a.questions,
        laughs: a.laughs,
        cries: a.cries,
        photos: a.photos,
        emoticons: a.emoticons,
        links: a.links,
        lateNight: a.lateNight,
        longestStreak: a.longestStreak,
        lastWordCount: a.lastWordCount,
        topWords: topN(a.words, 10),
        affectionWords: a.affectionWords,
      };
    })
    .sort((x, y) => y.messages - x.messages);

  return {
    from,
    to,
    totalMessages: total,
    activeDays: days.size,
    totalDays,
    byMonth,
    heatmap,
    peakHour,
    peakWeekday,
    busiestDay,
    longestSilenceDays,
    sessions: sessions.length,
    topWords: topN(words, 30),
    topEmojis: topN(emojis, 10),
    speakers,
  };
}
