import type { AffectionResult, AnalysisSettings, ChatStats, ParsedChat } from './types';
import { computeStats, filterMessages } from './stats';
import { computeAffection } from './affection';
import { anonymousName, buildAliasMap, unaliasText } from './mask';
import { buildExcerpts } from './sampler';
import { buildStatsSummary } from './prompt';
import { getRelationship } from './relationships';
import type { AiReport } from './reportSchema';
import { platform } from './platform';
import { buildChunks, runMemoryPass, type Chunk } from './memory';

export const MIN_MESSAGES_FOR_AI = 50;

export interface AiPayload {
  relationshipId: string;
  /** 기억 노트용 구간들 (platform.memoryPass 일 때만) */
  chunks?: Chunk[];
  statsSummary: unknown;
  excerpts: string;
  customRequest: string;
}

export interface LocalResult {
  roomName: string;
  createdAt: number;
  settings: AnalysisSettings;
  stats: ChatStats;
  affection: AffectionResult | null;
  /** 원래 이름 → 화면 표시 이름 (익명이면 참여자 A …) */
  display: Record<string, string>;
  /** P1 → 화면 표시 이름 */
  displayByAlias: Record<string, string>;
  /** AI 호출을 건너뛴 이유. null 이면 호출한다 */
  aiSkipReason: string | null;
  payload: AiPayload | null;
}

/**
 * 브라우저에서 통계와 AI 요청 본문을 만든다.
 * 이 함수가 끝나면 원본 메시지는 버려도 된다.
 */
export function prepareAnalysis(chat: ParsedChat, settings: AnalysisSettings): LocalResult {
  const msgs = filterMessages(chat.messages, settings.from, settings.to);
  const stats = computeStats(msgs, settings.from, settings.to);
  const relationship = getRelationship(settings.relationshipId);
  const affection = relationship.showAffection ? computeAffection(stats) : null;

  const names = stats.speakers.map((s) => s.name);
  const alias = buildAliasMap(names);
  const display: Record<string, string> = {};
  const displayByAlias: Record<string, string> = {};
  names.forEach((n, i) => {
    const shown = settings.anonymize ? anonymousName(i) : n;
    display[n] = shown;
    displayByAlias[alias.get(n)!] = shown;
  });

  let aiSkipReason: string | null = null;
  if (stats.speakers.length < 2) aiSkipReason = '대화한 사람이 한 명뿐이라 AI 해석은 건너뛰었어요.';
  else if (stats.totalMessages < MIN_MESSAGES_FOR_AI) aiSkipReason = '분석하기엔 대화가 너무 적어서 AI 해석은 건너뛰었어요.';

  let payload: AiPayload | null = null;
  if (!aiSkipReason) {
    const summary = buildStatsSummary(stats, alias, affection);
    payload = {
      relationshipId: relationship.id,
      statsSummary: { ...summary, me: settings.me ? alias.get(settings.me) ?? null : null },
      // 기억 노트가 있으면 발췌본은 말투 확인용이라 짧게
      excerpts: buildExcerpts(msgs, alias, platform.memoryPass ? 25_000 : undefined),
      chunks: platform.memoryPass ? buildChunks(msgs, alias) : undefined,
      customRequest: settings.customRequest.trim().slice(0, 200),
    };
  }

  return { roomName: chat.roomName, createdAt: Date.now(), settings, stats, affection, display, displayByAlias, aiSkipReason, payload };
}

/** 이 오류가 나면 기억 노트 만들기를 멈춘다 */
const FATAL_CODES = new Set(['bad_code', 'not_configured', 'api_key_invalid', 'rate_limited', 'network']);

async function postJson<T>(url: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      cache: 'no-store',
    });
  } catch {
    throw new AnalyzeError('network');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new AnalyzeError(data.error ?? `http_${res.status}`);
  return data as T;
}

export class AnalyzeError extends Error {
  constructor(public code: string) {
    super(code);
  }
}

export async function requestAiReport(
  payload: AiPayload,
  accessCode: string,
  onProgress: (stage: string) => void = () => {},
): Promise<AiReport> {
  if (platform.requestAi) return platform.requestAi(payload, accessCode, onProgress);

  // 1단계: 긴 대화는 구간마다 /api/memory 로 기억 노트를 만든다
  let memories = '';
  const { chunks, ...rest } = payload;
  if (chunks && chunks.length > 1) {
    memories = await runMemoryPass(
      chunks,
      async (chunk) =>
        (await postJson<{ note: unknown }>('/api/memory', {
          accessCode,
          relationshipId: payload.relationshipId,
          total: chunks.length,
          chunk,
        })).note,
      onProgress,
      (e) => e instanceof AnalyzeError && FATAL_CODES.has(e.code),
    );
  }

  // 2단계: 최종 리포트
  onProgress(memories ? '기억 노트를 바탕으로 리포트 쓰는 중' : 'AI가 대화를 읽는 중');
  const data = await postJson<{ report: AiReport }>('/api/analyze', { ...rest, memories, accessCode });
  return data.report;
}

/** AI 결과의 P1 … 을 화면 이름으로 바꾼다 */
export function localizeReport(r: AiReport, displayByAlias: Record<string, string>): AiReport {
  const map = new Map(Object.entries(displayByAlias));
  const t = (s: string) => unaliasText(s, map);
  return {
    roomTitle: t(r.roomTitle),
    oneLiner: t(r.oneLiner),
    highlights: r.highlights.map(t),
    topics: r.topics.map((x) => ({ ...x, name: t(x.name), description: t(x.description) })),
    speakers: r.speakers.map((s) => ({
      ...s,
      alias: map.get(s.alias) ?? s.alias,
      nickname: t(s.nickname),
      traits: s.traits.map(t),
      description: t(s.description),
      signaturePhrases: s.signaturePhrases.map(t),
    })),
    awards: r.awards.map((a) => ({ title: t(a.title), alias: map.get(a.alias) ?? t(a.alias), reason: t(a.reason) })),
    timeline: r.timeline.map((x) => ({ when: x.when, what: t(x.what) })),
    roomAnalysis: r.roomAnalysis.map((x) => ({ heading: t(x.heading), body: t(x.body) })),
    affectionComment: t(r.affectionComment),
    customAnswer: t(r.customAnswer),
    closingLine: t(r.closingLine),
  };
}

export function errorMessage(code: string): string {
  switch (code) {
    case 'bad_code':
      return '접근 코드가 맞지 않아요. 만든 사람에게 받은 코드를 다시 입력해 주세요.';
    case 'too_large':
      return '보낼 내용이 너무 커요. 분석 기간을 줄여 주세요.';
    case 'not_granted':
      return 'Claude 사용을 허용해야 AI 해석을 볼 수 있어요. 다시 시도를 누르고 허용해 주세요.';
    case 'rate_limited':
      return 'Claude 사용량이 잠시 가득 찼어요. 조금 뒤 다시 시도해 주세요.';
    case 'not_configured':
    case 'api_key_invalid':
      return '서버에 AI 키가 설정되지 않았어요. 만든 사람에게 알려 주세요.';
    default:
      return 'AI 해석을 불러오지 못했어요. 잠시 뒤 다시 시도해 주세요.';
  }
}
