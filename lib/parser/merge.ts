import type { Message, ParsedChat } from '../types';
import { parseChat, UnsupportedFormatError } from './index';

export interface TextFile {
  name: string;
  text: string;
}

export type MergedChat = Required<Pick<ParsedChat, 'sourceFiles' | 'skippedFiles' | 'duplicates'>> & ParsedChat;

const keyOf = (m: Message) => `${m.ts}\u0001${m.speaker}\u0001${m.text}`;

/**
 * 여러 txt 를 하나의 대화로 합친다.
 * 긴 대화방은 내보내기 파일이 여러 개로 나뉘고, 기간이 겹칠 수 있어서 같은 메시지는 한 번만 센다.
 * (같은 사람이 같은 분에 같은 말을 두 번 보낸 경우도 한 번으로 셀 수 있다는 한계가 있다.
 *  한 파일 안에서는 겹치지 않으므로, 파일 사이에서만 중복을 제거한다.)
 */
export function parseFiles(files: TextFile[]): MergedChat {
  const parsed: ParsedChat[] = [];
  const skippedFiles: string[] = [];
  for (const f of files) {
    try {
      const c = parseChat(f.text, f.name);
      if (c.messages.length) parsed.push(c);
      else skippedFiles.push(f.name);
    } catch (e) {
      if (e instanceof UnsupportedFormatError) skippedFiles.push(f.name);
      else throw e;
    }
  }
  if (parsed.length === 0) throw new UnsupportedFormatError();

  // 시작 시각 순으로 합친다
  parsed.sort((a, b) => (a.messages[0]?.ts ?? 0) - (b.messages[0]?.ts ?? 0));

  const seen = new Map<string, number>(); // key → 어느 파일에서 처음 봤는지
  const messages: Message[] = [];
  let duplicates = 0;
  parsed.forEach((c, fileIdx) => {
    for (const m of c.messages) {
      const k = keyOf(m);
      const first = seen.get(k);
      if (first !== undefined && first !== fileIdx) {
        duplicates++;
        continue;
      }
      if (first === undefined) seen.set(k, fileIdx);
      messages.push(m);
    }
  });
  const sorted = messages
    .map((m, i) => ({ m, i }))
    .sort((a, b) => a.m.ts - b.m.ts || a.i - b.i)
    .map((x) => x.m);

  const counts = new Map<string, number>();
  for (const m of sorted) if (m.type !== 'system') counts.set(m.speaker, (counts.get(m.speaker) ?? 0) + 1);

  return {
    roomName: parsed[0].roomName,
    format: parsed[0].format,
    messages: sorted,
    participants: [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([n]) => n),
    totalLines: parsed.reduce((s, c) => s + c.totalLines, 0),
    failedLines: parsed.reduce((s, c) => s + c.failedLines, 0),
    sourceFiles: parsed.length,
    skippedFiles,
    duplicates,
  };
}
