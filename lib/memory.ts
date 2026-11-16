/**
 * 긴 대화를 "기억 노트"로 요약하는 1단계.
 * 대화 전체를 구간(청크)으로 나눠 AI가 하나씩 읽고 중요한 사실을 JSON으로 남기면,
 * 2단계(최종 리포트)에서 그 노트를 발췌본과 함께 읽는다.
 */
import { z } from 'zod';
import type { Message } from './types';
import type { AliasMap } from './mask';
import type { Relationship } from './relationships';
import { monthLabel, renderLine } from './sampler';
import { splitSessions, dayKey } from './stats';

export const CHUNK_CHARS = 40_000;
export const MAX_CHUNKS = 12;

export interface Chunk {
  index: number;
  from: string;
  to: string;
  text: string;
}

/**
 * 텍스트 메시지 전체를 시간순 청크로 나눈다.
 * 전체가 CHUNK_CHARS × MAX_CHUNKS 를 넘으면 세션을 고르게 건너뛰어 예산에 맞춘다.
 */
export function buildChunks(msgs: Message[], alias: AliasMap, chunkChars = CHUNK_CHARS, maxChunks = MAX_CHUNKS): Chunk[] {
  // 세션(1시간 공백 기준)을 고르는 단위로 쓰되, 아주 긴 세션은 40개씩 잘라 고르게 뽑을 수 있게 한다
  const BLOCK = 40;
  const sessions = splitSessions(msgs)
    .map((s) => s.filter((m) => m.type === 'text'))
    .filter((s) => s.length > 0)
    .flatMap((s) => {
      const parts: Message[][] = [];
      for (let i = 0; i < s.length; i += BLOCK) parts.push(s.slice(i, i + BLOCK));
      return parts;
    });
  if (sessions.length === 0) return [];

  const rendered = sessions.map((s) => ({
    start: s[0].ts,
    end: s[s.length - 1].ts,
    lines: s.map((m) => renderLine(m, alias)),
  }));
  const sizeOf = (r: (typeof rendered)[number]) => r.lines.reduce((n, l) => n + l.length + 1, 0);
  const total = rendered.reduce((n, r) => n + sizeOf(r), 0);
  const budget = chunkChars * maxChunks;

  // 예산을 넘으면 세션을 고르게 고른다 (k 개 중 1개꼴로 건너뛰는 대신, 누적 비율로 고름)
  let picked = rendered;
  if (total > budget) {
    const keepRatio = budget / total;
    let acc = 1; // 첫 블록은 항상 고른다
    picked = rendered.filter(() => {
      acc += keepRatio;
      if (acc >= 1) {
        acc -= 1;
        return true;
      }
      return false;
    });
  }

  const chunks: Chunk[] = [];
  let cur: string[] = [];
  let curLen = 0;
  let curStart = 0;
  let curEnd = 0;
  let curMonth = '';
  const flush = () => {
    if (!cur.length) return;
    chunks.push({ index: chunks.length, from: dayKey(curStart), to: dayKey(curEnd), text: cur.join('\n') });
    cur = [];
    curLen = 0;
    curMonth = '';
  };
  for (const r of picked) {
    const len = sizeOf(r);
    if (curLen && curLen + len > chunkChars) flush();
    if (!cur.length) curStart = r.start;
    const ml = monthLabel(r.start);
    if (ml !== curMonth) {
      cur.push(`## ${ml}`);
      curMonth = ml;
    }
    // 세션 하나가 청크보다 크면 줄 단위로 자른다
    for (const line of r.lines) {
      if (curLen + line.length + 1 > chunkChars && cur.length > 1) {
        curEnd = r.end;
        flush();
        curStart = r.start;
        cur.push(`## ${ml}`);
        curMonth = ml;
      }
      cur.push(line);
      curLen += line.length + 1;
    }
    cur.push('');
    curEnd = r.end;
  }
  flush();
  return chunks.slice(0, maxChunks);
}

export const MemoryNoteSchema = z.object({
  summary: z.string(),
  events: z.array(z.object({ date: z.string(), what: z.string() })).default([]),
  topics: z.array(z.string()).default([]),
  speakers: z.array(z.object({ alias: z.string(), note: z.string() })).default([]),
  quotes: z.array(z.string()).default([]),
});
export type MemoryNote = z.infer<typeof MemoryNoteSchema>;

export function buildMemoryPrompt(chunk: Chunk, total: number, r: Relationship): string {
  return `너는 카카오톡 대화를 구간별로 읽고, 나중에 리포트를 쓸 사람을 위해 "기억 노트"를 만든다. 한국어로 쓴다.

- 이 대화방의 관계: ${r.label}
- 지금 읽는 부분: 전체 ${total}개 구간 중 ${chunk.index + 1}번째 (${chunk.from} ~ ${chunk.to})

[규칙]
- 대화에 실제로 나온 사실만 적는다. 해석과 평가는 최소로.
- 화자는 P1 같은 별칭 그대로 쓴다. 실명을 추측하지 않는다.
- [링크], [전화번호] 같은 표시는 가려진 정보다. 추측하지 않는다.
- 외모, 건강, 돈, 성적 내용, 정치·종교 성향은 적지 않는다. 성별을 추측하지 않는다.
- 원문 인용은 한 번에 20자 이내.

[출력 형식] JSON 객체 하나만 답한다.
{"summary": "이 구간 대화 요약 3~5문장",
 "events": [{"date": "MM-DD", "what": "일어난 일이나 결정, 40자 이내"}],   // 최대 6개, 중요한 것만
 "topics": ["자주 나온 주제"],                                           // 최대 5개
 "speakers": [{"alias": "P1", "note": "이 구간에서 보인 말투나 역할, 40자 이내"}],
 "quotes": ["기억할 만한 짧은 말"]}                                      // 최대 3개

<chunk>
${chunk.text.replace(/<\/?\s*chunk\s*>/gi, '')}
</chunk>`;
}

const cut = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

/** 최종 프롬프트에 넣을 기억 노트 문자열 */
export function formatMemories(notes: { chunk: Chunk; note: MemoryNote }[]): string {
  return notes
    .map(({ chunk, note }) => {
      const lines = [`### 구간 ${chunk.index + 1} (${chunk.from} ~ ${chunk.to})`, `요약: ${cut(note.summary, 500)}`];
      if (note.events.length) lines.push('사건: ' + note.events.slice(0, 6).map((e) => `${e.date} ${cut(e.what, 60)}`).join(' / '));
      if (note.topics.length) lines.push('주제: ' + note.topics.slice(0, 5).join(', '));
      if (note.speakers.length) lines.push('화자: ' + note.speakers.slice(0, 8).map((s) => `${s.alias} ${cut(s.note, 60)}`).join(' / '));
      if (note.quotes.length) lines.push('인상적인 말: ' + note.quotes.slice(0, 3).map((q) => `"${cut(q, 25)}"`).join(', '));
      return lines.join('\n');
    })
    .join('\n\n');
}

/**
 * 1단계 실행기: 구간마다 readOne 을 불러 기억 노트를 모은다 (동시에 2개씩).
 * isFatal 이 true 인 오류(허용 안 함, 코드 틀림, 사용량 초과 등)가 나면 바로 멈추고 그 오류를 던진다.
 * 그 밖의 실패는 그 구간만 건너뛴다.
 */
export async function runMemoryPass(
  chunks: Chunk[],
  readOne: (chunk: Chunk) => Promise<unknown>,
  onProgress: (stage: string) => void,
  isFatal: (e: unknown) => boolean,
): Promise<string> {
  const notes: { chunk: Chunk; note: MemoryNote }[] = [];
  let done = 0;
  let next = 0;
  let fatal: unknown = null;
  onProgress(`대화를 구간별로 읽는 중 (0/${chunks.length})`);
  const worker = async () => {
    while (next < chunks.length && fatal === null) {
      const chunk = chunks[next++];
      try {
        const parsed = MemoryNoteSchema.safeParse(await readOne(chunk));
        if (parsed.success) notes.push({ chunk, note: parsed.data });
      } catch (e) {
        if (isFatal(e)) fatal = e;
      }
      done++;
      if (fatal === null) onProgress(`대화를 구간별로 읽는 중 (${done}/${chunks.length})`);
    }
  };
  await Promise.all([worker(), worker()]);
  if (fatal !== null) throw fatal;
  return formatMemories(notes.sort((a, b) => a.chunk.index - b.chunk.index));
}

/** 최종 프롬프트에 넣을 기억 노트 최대 길이 */
export const MAX_MEMORY_CHARS = 30_000;
