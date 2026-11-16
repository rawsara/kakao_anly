import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { parseChat, UnsupportedFormatError } from '@/lib/parser';

const dir = path.join(__dirname, 'fixtures');
const expected = JSON.parse(fs.readFileSync(path.join(dir, 'expected.json'), 'utf8'));

type Item = { h: number; mi: number; speaker?: string; text: string; system?: boolean };
const flat: (Item & { y: number; m: number; d: number })[] = expected.days.flatMap(
  (d: { y: number; m: number; d: number; items: Item[] }) => d.items.map((it) => ({ ...it, y: d.y, m: d.m, d: d.d })),
);

describe.each([
  ['pc', 'pc.txt'],
  ['android', 'android.txt'],
  ['ios', 'ios.txt'],
])('%s 형식', (format, file) => {
  const raw = fs.readFileSync(path.join(dir, file), 'utf8');
  const chat = parseChat(raw, file);

  it('형식과 방 이름을 알아본다', () => {
    expect(chat.format).toBe(format);
    expect(chat.roomName).toBe('테스트방');
    expect(chat.failedLines).toBe(0);
  });

  it('메시지 수와 순서, 화자, 본문이 같다', () => {
    expect(chat.messages.length).toBe(flat.length);
    chat.messages.forEach((m, i) => {
      const e = flat[i];
      expect(m.text).toBe(e.text);
      if (e.system) {
        expect(m.type).toBe('system');
        expect(m.speaker).toBe('');
      } else {
        expect(m.speaker).toBe(e.speaker);
      }
    });
  });

  it('시각을 정확히 읽는다 (오전 12시 = 0시, 오후 12시 = 12시)', () => {
    chat.messages.forEach((m, i) => {
      const e = flat[i];
      if (e.system && format === 'pc') return; // PC 시스템 메시지는 시간이 없다
      const dt = new Date(m.ts);
      expect([dt.getFullYear(), dt.getMonth() + 1, dt.getDate(), dt.getHours(), dt.getMinutes()]).toEqual([
        e.y,
        e.m,
        e.d,
        e.h,
        e.mi,
      ]);
    });
  });

  it('메시지 종류를 나눈다', () => {
    const typeOf = (text: string) => chat.messages.find((m) => m.text === text)?.type;
    expect(typeOf('사진')).toBe('photo');
    expect(typeOf('사진 3장')).toBe('photo');
    expect(typeOf('동영상')).toBe('video');
    expect(typeOf('이모티콘')).toBe('emoticon');
    expect(typeOf('음성메시지')).toBe('voice');
    expect(typeOf('파일: 회의록.pdf')).toBe('file');
    expect(typeOf('삭제된 메시지입니다.')).toBe('deleted');
    expect(typeOf('https://example.com/a')).toBe('link');
    expect(typeOf('점심 뭐 먹어?')).toBe('text');
  });

  it('참여자를 메시지 많은 순으로 정리한다', () => {
    expect(chat.participants).toEqual(['민지', '준호', '[팀장] 서연 :)']);
  });
});

describe('지원하지 않는 파일', () => {
  it('아무 텍스트는 거절한다', () => {
    expect(() => parseChat('안녕하세요\n그냥 메모입니다\n')).toThrow(UnsupportedFormatError);
  });
});
