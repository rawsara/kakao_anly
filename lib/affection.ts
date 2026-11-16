import type { AffectionResult, ChatStats, SpeakerStats } from './types';

interface Item {
  label: string;
  weight: number;
  /** A와 B의 값. 큰 쪽이 '관심이 더 많은' 쪽이 되도록 만든다 */
  values: (a: SpeakerStats, b: SpeakerStats) => [number, number];
}

const ITEMS: Item[] = [
  { label: '먼저 말 걸기', weight: 0.25, values: (a, b) => [a.initiations, b.initiations] },
  // 답장이 빠를수록 내 몫이 커지도록 상대의 답장 시간을 쓴다
  {
    label: '답장 속도',
    weight: 0.25,
    // 한쪽이라도 답장 기록이 없으면 비교하지 않는다 (0.5)
    values: (a, b) =>
      a.medianReplyMin === null || b.medianReplyMin === null ? [0, 0] : [b.medianReplyMin, a.medianReplyMin],
  },
  { label: '보낸 글자 수', weight: 0.15, values: (a, b) => [a.chars, b.chars] },
  { label: '질문', weight: 0.15, values: (a, b) => [a.questions, b.questions] },
  { label: '애정 표현', weight: 0.1, values: (a, b) => [a.affectionWords, b.affectionWords] },
  { label: '대화 이어가기', weight: 0.1, values: (a, b) => [a.lastWordCount, b.lastWordCount] },
];

export const BALANCED_GAP = 6;

function shareOf(a: number, b: number): number {
  return a + b === 0 ? 0.5 : a / (a + b);
}

/** 화자가 정확히 2명일 때만 결과를 돌려준다 */
export function computeAffection(stats: ChatStats): AffectionResult | null {
  if (stats.speakers.length !== 2) return null;
  const [A, B] = stats.speakers;
  const breakdown = ITEMS.map((it) => {
    const [va, vb] = it.values(A, B);
    return { label: it.label, shareA: shareOf(va, vb), weight: it.weight };
  });
  const scoreA = Math.round(100 * breakdown.reduce((s, x) => s + x.weight * x.shareA, 0));
  const scoreB = 100 - scoreA;
  const verdict = Math.abs(scoreA - scoreB) < BALANCED_GAP ? 'balanced' : scoreA > scoreB ? A.name : B.name;
  return {
    nameA: A.name,
    nameB: B.name,
    scoreA,
    scoreB,
    breakdown: breakdown.map(({ label, shareA }) => ({ label, shareA: Math.round(shareA * 1000) / 1000 })),
    verdict,
  };
}
