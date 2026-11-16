import { describe, expect, it } from 'vitest';
import { computeStats, filterMessages, tokenize } from '@/lib/stats';
import { computeAffection } from '@/lib/affection';
import type { Message } from '@/lib/types';

const T = (d: number, h: number, mi: number) => new Date(2026, 0, d, h, mi).getTime();
const msg = (d: number, h: number, mi: number, speaker: string, text: string, type: Message['type'] = 'text'): Message => ({
  ts: T(d, h, mi),
  speaker,
  text,
  type,
});

// 손으로 계산할 수 있는 작은 대화
const sample: Message[] = [
  msg(1, 9, 0, 'A', '좋은 아침 ❤'), // 선톡 A (첫 메시지)
  msg(1, 9, 10, 'B', '응 잘 잤어?'), // B 답장 10분, 질문
  msg(1, 9, 12, 'A', 'ㅋㅋㅋ 잘잤지'), // A 답장 2분
  msg(1, 9, 13, 'A', '너는?'), // A 연속 2, 질문
  msg(1, 9, 14, 'A', '사진', 'photo'), // A 연속 3
  msg(1, 9, 44, 'B', '나도 ㅠㅠ'), // B 답장 30분, 세션 1 끝 (B)
  msg(1, 20, 0, 'B', '저녁 먹었어?'), // 4시간 이상 → 선톡 B, 새 세션, 질문
  msg(1, 20, 4, 'A', '응 보고싶어'), // A 답장 4분, 애정표현, 세션 2 끝 (A)
  { ts: T(1, 20, 5), speaker: '', text: '누군가님이 나갔습니다.', type: 'system' },
  msg(5, 2, 0, 'A', '새벽이다'), // 선톡 A, 심야, 새 세션 3 끝 (A)
];

describe('computeStats', () => {
  const from = T(1, 0, 0);
  const to = T(5, 23, 59);
  const msgs = filterMessages(sample, from, to);
  const s = computeStats(msgs, from, to);
  const A = s.speakers.find((x) => x.name === 'A')!;
  const B = s.speakers.find((x) => x.name === 'B')!;

  it('시스템 메시지를 뺀다', () => {
    expect(s.totalMessages).toBe(9);
  });

  it('메시지 수와 비율', () => {
    expect(A.messages).toBe(6);
    expect(B.messages).toBe(3);
    expect(s.speakers[0].name).toBe('A');
    expect(A.share).toBeCloseTo(6 / 9);
  });

  it('선톡', () => {
    expect(A.initiations).toBe(2);
    expect(B.initiations).toBe(1);
  });

  it('답장 시간 중앙값', () => {
    // A: 2, 4 → 3 / B: 10, 30 → 20
    expect(A.medianReplyMin).toBe(3);
    expect(B.medianReplyMin).toBe(20);
  });

  it('연속톡, 질문, 웃음, 울음, 사진, 심야', () => {
    expect(A.longestStreak).toBe(3);
    expect(B.longestStreak).toBe(1);
    expect(A.questions).toBe(1);
    expect(B.questions).toBe(2);
    expect(A.laughs).toBe(1);
    expect(B.cries).toBe(1);
    expect(A.photos).toBe(1);
    expect(A.lateNight).toBe(1);
  });

  it('세션과 마지막 말', () => {
    expect(s.sessions).toBe(3);
    expect(A.lastWordCount).toBe(2);
    expect(B.lastWordCount).toBe(1);
  });

  it('날짜 지표', () => {
    expect(s.activeDays).toBe(2);
    expect(s.totalDays).toBe(5);
    expect(s.longestSilenceDays).toBe(3);
    expect(s.busiestDay).toEqual({ date: '2026-01-01', count: 8 });
    expect(s.byMonth).toEqual([{ month: '2026-01', count: 9 }]);
    expect(s.peakHour).toBe(9);
  });

  it('애정 표현과 이모지', () => {
    expect(A.affectionWords).toBe(2);
    expect(s.topEmojis[0]).toEqual({ key: '❤', count: 1 });
  });

  it('관심도 지수', () => {
    const r = computeAffection(s)!;
    // 선톡 A 2/3, 답장속도 A 20/23, 글자수, 질문 A 1/3, 애정 A 1, 이어가기 A 2/3
    const charsA = A.chars / (A.chars + B.chars);
    const expected = Math.round(100 * (0.25 * (2 / 3) + 0.25 * (20 / 23) + 0.15 * charsA + 0.15 * (1 / 3) + 0.1 * 1 + 0.1 * (2 / 3)));
    expect(r.scoreA).toBe(expected);
    expect(r.scoreA + r.scoreB).toBe(100);
    expect(r.verdict).toBe('A');
  });

  it('3명 이상이면 관심도 지수가 없다', () => {
    const s3 = computeStats([...msgs, msg(5, 3, 0, 'C', '안녕')], from, to);
    expect(computeAffection(s3)).toBeNull();
  });
});

describe('tokenize', () => {
  it('짧은 말, 숫자, ㅋㅋ, 불용어, 가리기 치환어를 뺀다', () => {
    expect(tokenize('진짜 김치찌개!! ㅋㅋㅋ 3000 a [링크] 맛있겠다')).toEqual(['김치찌개', '맛있겠다']);
  });
});

describe('성능', () => {
  it('10만 개 메시지를 3초 안에 계산한다', () => {
    const big: Message[] = [];
    const base = T(1, 0, 0);
    for (let i = 0; i < 100_000; i++) {
      big.push({ ts: base + i * 97_000, speaker: i % 3 ? 'A' : 'B', text: '오늘 저녁 뭐 먹을까 ㅋㅋㅋ 치킨?', type: 'text' });
    }
    const t0 = performance.now();
    computeStats(big, big[0].ts, big[big.length - 1].ts);
    expect(performance.now() - t0).toBeLessThan(3000);
  });
});
