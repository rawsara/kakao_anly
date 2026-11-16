import { getRelationship } from '@/lib/relationships';
import { buildSystemPrompt, buildUserMessage } from '@/lib/prompt';
import { AiReportSchema, reportJsonSchema, tidyReport } from '@/lib/reportSchema';
import { MAX_MEMORY_CHARS } from '@/lib/memory';
import { DEFAULT_MODEL, callTool, fail, handleLlmError, ok, readRequest } from '@/lib/server/llm';

export const maxDuration = 60;

interface Body {
  accessCode?: unknown;
  relationshipId?: unknown;
  statsSummary?: unknown;
  excerpts?: unknown;
  customRequest?: unknown;
  /** 1단계(/api/memory)에서 만든 기억 노트를 정리한 문자열 */
  memories?: unknown;
}

/** 2단계: 통계 요약 + 발췌본 + 기억 노트로 최종 리포트를 쓴다 */
export async function POST(req: Request) {
  const body = await readRequest<Body>(req);
  if (body instanceof Response) return body;
  if (typeof body.excerpts !== 'string' || typeof body.statsSummary !== 'object' || !body.statsSummary) {
    return fail(400, 'bad_request');
  }

  const relationship = getRelationship(String(body.relationshipId ?? 'other'));
  const summary = body.statsSummary as { affection?: unknown };
  const showAffection = relationship.showAffection && !!summary.affection;
  const customRequest = typeof body.customRequest === 'string' ? body.customRequest : '';
  const memories = typeof body.memories === 'string' ? body.memories.slice(0, MAX_MEMORY_CHARS) : '';

  try {
    const report = await callTool({
      model: process.env.ANTHROPIC_MODEL || DEFAULT_MODEL,
      maxTokens: 6000,
      system: buildSystemPrompt(relationship, showAffection, 'tool', !!memories),
      user: buildUserMessage(body.statsSummary, body.excerpts, customRequest, memories),
      toolName: 'submit_report',
      toolDescription: '완성한 카카오톡 대화 분석 리포트를 제출한다.',
      inputSchema: reportJsonSchema(),
      parse: (input) => {
        const r = AiReportSchema.safeParse(input);
        return r.success ? tidyReport(r.data) : null;
      },
    });
    return ok({ report });
  } catch (e) {
    return handleLlmError(e);
  }
}
