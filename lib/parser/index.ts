import type { ChatFormat, Message, ParsedChat } from '../types';
import { detectFormat } from './detect';
import {
  HEADER_LINE,
  MOBILE_DATE_ONLY,
  MOBILE_LINE,
  MOBILE_SPEAKER,
  PC_DATE,
  PC_MESSAGE,
  ROOM_NAME,
  classify,
  isSystemSentence,
  to24,
} from './formats';

export class UnsupportedFormatError extends Error {
  constructor() {
    super('카카오톡 txt 내보내기 파일 형식을 알아보지 못했어요.');
    this.name = 'UnsupportedFormatError';
  }
}

function normalize(raw: string): string[] {
  return raw.replace(/^﻿/, '').replace(/\r\n?/g, '\n').split('\n');
}

function makeTs(y: number, mo: number, d: number, h: number, mi: number): number {
  return new Date(y, mo - 1, d, h, mi, 0, 0).getTime();
}

function finalize(messages: Message[]): Message[] {
  for (const m of messages) {
    m.text = m.text.replace(/\s+$/, '');
    if (m.type !== 'system') m.type = classify(m.text);
  }
  // 시간 역전이 거의 없지만 안전하게 안정 정렬
  return messages
    .map((m, i) => ({ m, i }))
    .sort((a, b) => a.m.ts - b.m.ts || a.i - b.i)
    .map((x) => x.m);
}

export function parseChat(raw: string, fileName = '카카오톡 대화'): ParsedChat {
  const lines = normalize(raw);
  const format = detectFormat(lines);
  if (!format) throw new UnsupportedFormatError();

  let roomName = fileName.replace(/\.txt$/i, '');
  const first = lines.find((l) => l.trim() !== '') ?? '';
  const rm = ROOM_NAME.exec(first.trim());
  if (rm) roomName = rm[1].trim();

  const messages: Message[] = [];
  let failedLines = 0;
  let totalLines = 0;
  let started = false;
  // PC 형식은 날짜 줄로 현재 날짜를 갱신한다
  let curDate: [number, number, number] | null = null;
  let lastTs = 0;

  const append = (line: string): boolean => {
    const prev = messages[messages.length - 1];
    if (!prev || prev.type === 'system') return false;
    prev.text += '\n' + line;
    return true;
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!started) {
      if (line.trim() === '' || (i < 5 && HEADER_LINE.test(line))) continue;
      started = true;
    }
    totalLines++;

    if (format === 'pc') {
      const dm = PC_DATE.exec(line);
      if (dm) {
        curDate = [+dm[1], +dm[2], +dm[3]];
        continue;
      }
      const mm = PC_MESSAGE.exec(line);
      if (mm && curDate) {
        lastTs = makeTs(curDate[0], curDate[1], curDate[2], to24(mm[2], +mm[3]), +mm[4]);
        messages.push({ ts: lastTs, speaker: mm[1].trim(), text: mm[5] ?? '', type: 'text' });
        continue;
      }
      if (curDate && line.trim() && isSystemSentence(line)) {
        messages.push({ ts: lastTs || makeTs(...curDate, 0, 0), speaker: '', text: line.trim(), type: 'system' });
        continue;
      }
    } else {
      if (MOBILE_DATE_ONLY.test(line)) continue;
      const mm = MOBILE_LINE.exec(line);
      if (mm) {
        const ts = makeTs(+mm[1], +mm[2], +mm[3], to24(mm[4], +mm[5]), +mm[6]);
        const rest = mm[7];
        if (rest === undefined || rest.trim() === '') {
          // 날짜 구분선 (시간만 있고 내용 없음)
          continue;
        }
        lastTs = ts;
        const sm = MOBILE_SPEAKER.exec(rest);
        if (sm) {
          messages.push({ ts, speaker: sm[1].trim(), text: sm[2] ?? '', type: 'text' });
        } else {
          messages.push({ ts, speaker: '', text: rest.trim(), type: 'system' });
        }
        continue;
      }
    }

    // 어떤 패턴에도 안 맞음 → 앞 메시지의 다음 줄
    if (!append(line)) {
      if (line.trim() !== '') failedLines++;
    }
  }

  const sorted = finalize(messages);
  const counts = new Map<string, number>();
  for (const m of sorted) {
    if (m.type === 'system') continue;
    counts.set(m.speaker, (counts.get(m.speaker) ?? 0) + 1);
  }
  const participants = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([n]) => n);

  return { roomName, format: format as ChatFormat, messages: sorted, participants, totalLines, failedLines };
}
