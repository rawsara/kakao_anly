import Anthropic from '@anthropic-ai/sdk';
import { timingSafeEqual } from 'node:crypto';
import { getRelationship } from '@/lib/relationships';
import { buildSystemPrompt, buildUserMessage } from '@/lib/prompt';
import { AiReportSchema, reportJsonSchema, tidyReport } from '@/lib/reportSchema';

export const maxDuration = 60;

const MAX_BODY_BYTES = 200 * 1024;
const DEFAULT_MODEL = 'claude-sonnet-5-5';
const TOOL_NAME = 'submit_report';

/**
 * 개인정보 원칙: 요청 본문을 로그로 남기지 않는다. 저장하지 않는다.
 * 오류 로그에는 상태 코드와 오류 종류만 남긴다.
 */
function fail(status: number, error: string, kind = '') {
  if (status >= 500) console.error(`[analyze] ${status} ${error}${kind ? ' ' + kind : ''}`);
  return Response.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } });
}

function codeMatches(given: unknown): boolean {
  const expected = process.env.ACCESS_CODE ?? '';
  if (!expected) return process.env.NODE_ENV !== 'production'; // 로컬 개발에서만 코드 없이 허용
  if (typeof given !== 'string') return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

interface Body {
  accessCode?: unknown;
  relationshipId?: unknown;
  statsSummary?: unknown;
  excerpts?: unknown;
  customRequest?: unknown;
}

export async function POST(req: Request) {
  const raw = await req.text();
  if (Buffer.byteLength(raw) > MAX_BODY_BYTES) return fail(413, 'too_large');

  let body: Body;
  try {
    body = JSON.parse(raw);
  } catch {
    return fail(400, 'bad_json');
  }

  if (!codeMatches(body.accessCode)) return fail(401, 'bad_code');
  if (typeof body.excerpts !== 'string' || typeof body.statsSummary !== 'object' || !body.statsSummary) {
    return fail(400, 'bad_request');
  }
  if (!process.env.ANTHROPIC_API_KEY) return fail(500, 'not_configured');

  const relationship = getRelationship(String(body.relationshipId ?? 'other'));
  const summary = body.statsSummary as { affection?: unknown };
  const showAffection = relationship.showAffection && !!summary.affection;
  const customRequest = typeof body.customRequest === 'string' ? body.customRequest : '';

  const client = new Anthropic();
  const system = buildSystemPrompt(relationship, showAffection);
  const userMessage = buildUserMessage(body.statsSummary, body.excerpts, customRequest);
  const inputSchema = reportJsonSchema();

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await client.messages.create({
        model: process.env.ANTHROPIC_MODEL || DEFAULT_MODEL,
        max_tokens: 6000,
        system,
        messages: [{ role: 'user', content: userMessage }],
        tools: [
          {
            name: TOOL_NAME,
            description: '완성한 카카오톡 대화 분석 리포트를 제출한다.',
            input_schema: inputSchema as Anthropic.Tool['input_schema'],
          },
        ],
        tool_choice: { type: 'tool', name: TOOL_NAME },
      });
      const block = res.content.find((c) => c.type === 'tool_use');
      if (!block || block.type !== 'tool_use') continue;
      const parsed = AiReportSchema.safeParse(block.input);
      if (!parsed.success) continue;
      return Response.json({ report: tidyReport(parsed.data) }, { headers: { 'Cache-Control': 'no-store' } });
    } catch (e) {
      const status = e instanceof Anthropic.APIError ? e.status : undefined;
      if (status === 401 || status === 403) return fail(500, 'api_key_invalid');
      if (attempt === 1) return fail(502, 'llm_error', `${status ?? ''} ${(e as Error).name}`);
    }
  }
  return fail(502, 'invalid_output');
}
