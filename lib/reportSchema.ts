import { z } from 'zod';

export const MAX_AI_SPEAKERS = 8;

export const AiReportSchema = z.object({
  roomTitle: z.string().describe('이 톡방에 붙이는 한 줄 별명, 20자 이내'),
  oneLiner: z.string().describe('톡방 한 줄 요약, 60자 이내'),
  highlights: z.array(z.string()).describe('재미있는 발견 3~5개, 각 80자 이내'),
  topics: z
    .array(
      z.object({
        name: z.string().describe('주제 이름, 10자 이내'),
        percent: z.number().describe('대화에서 차지하는 비율(%), 전체 합 100'),
        description: z.string().describe('주제 설명 한 문장, 60자 이내'),
      }),
    )
    .describe('대화 주제 4~6개'),
  speakers: z
    .array(
      z.object({
        alias: z.string().describe('P1 같은 별칭 그대로'),
        nickname: z.string().describe('별명, 12자 이내 (예: 새벽 감성 담당)'),
        traits: z.array(z.string()).describe('특징 키워드 3개, 각 8자 이내'),
        description: z.string().describe('말투와 대화 습관 2~3문장'),
        signaturePhrases: z.array(z.string()).describe('자주 쓰는 표현 최대 3개, 각 15자 이내'),
      }),
    )
    .describe('화자별 소개. <stats>의 speakers 에 있는 화자 모두'),
  awards: z
    .array(
      z.object({
        title: z.string().describe('상 이름, 12자 이내'),
        alias: z.string().describe('받는 사람 별칭'),
        reason: z.string().describe('이유 한 문장, 50자 이내'),
      }),
    )
    .describe('어워드 3~5개. 2명 대화면 빈 배열 가능'),
  timeline: z
    .array(
      z.object({
        when: z.string().describe('언제. YYYY.MM 또는 YYYY.MM.DD'),
        what: z.string().describe('무슨 일이 있었는지 한 문장, 50자 이내'),
      }),
    )
    .default([])
    .describe('대화 전체에서 중요했던 순간 3~8개, 시간순'),
  roomAnalysis: z
    .array(z.object({ heading: z.string(), body: z.string() }))
    .describe('차분한 분석 2~4개 문단. heading 15자 이내, body 3~5문장'),
  affectionComment: z.string().describe('관심도 지수 해설. 관심도 지수가 없으면 빈 문자열'),
  customAnswer: z.string().describe('사용자 추가 요청에 대한 답. 요청이 없으면 빈 문자열'),
  closingLine: z.string().describe('리포트 마무리 한 문장'),
});

export type AiReport = z.infer<typeof AiReportSchema>;

/** Anthropic 도구 input_schema 로 쓸 JSON 스키마 */
export function reportJsonSchema(): Record<string, unknown> {
  const schema = z.toJSONSchema(AiReportSchema) as Record<string, unknown>;
  delete schema.$schema;
  return schema;
}

const cut = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

/** 길이와 개수를 정리한다 (모델이 조금 넘쳐도 화면이 깨지지 않게) */
export function tidyReport(r: AiReport): AiReport {
  const topics = r.topics.slice(0, 6).filter((t) => t.percent >= 0);
  const sum = topics.reduce((s, t) => s + t.percent, 0) || 1;
  const normalized = topics.map((t) => ({ ...t, name: cut(t.name, 14), percent: Math.round((t.percent / sum) * 100) }));
  // 반올림 오차는 첫 항목에 더한다
  const diff = 100 - normalized.reduce((s, t) => s + t.percent, 0);
  if (normalized.length) normalized[0].percent += diff;

  return {
    ...r,
    roomTitle: cut(r.roomTitle, 24),
    oneLiner: cut(r.oneLiner, 80),
    highlights: r.highlights.slice(0, 5).map((h) => cut(h, 110)),
    topics: normalized.sort((a, b) => b.percent - a.percent),
    speakers: r.speakers.slice(0, MAX_AI_SPEAKERS).map((s) => ({
      ...s,
      nickname: cut(s.nickname, 16),
      traits: s.traits.slice(0, 3).map((t) => cut(t, 12)),
      signaturePhrases: s.signaturePhrases.slice(0, 3).map((p) => cut(p, 20)),
    })),
    awards: r.awards.slice(0, 5),
    timeline: r.timeline.slice(0, 8).map((t) => ({ when: cut(t.when, 14), what: cut(t.what, 80) })),
    roomAnalysis: r.roomAnalysis.slice(0, 4),
  };
}
