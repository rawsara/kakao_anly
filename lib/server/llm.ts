import 'server-only';
import Anthropic from '@anthropic-ai/sdk';
import { timingSafeEqual } from 'node:crypto';

/**
 * 서버 공통 도우미.
 * 개인정보 원칙: 요청 본문을 로그로 남기지 않는다. 저장하지 않는다.
 * 오류 로그에는 상태 코드와 오류 종류만 남긴다.
 */

export const MAX_BODY_BYTES = 200 * 1024;
export const DEFAULT_MODEL = 'claude-sonnet-5-5';
export const DEFAULT_MEMORY_MODEL = 'claude-haiku-5-5';

export function fail(status: number, error: string, kind = '') {
  if (status >= 500) console.error(`[api] ${status} ${error}${kind ? ' ' + kind : ''}`);
  return Response.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } });
}

export function ok(data: unknown) {
  return Response.json(data, { headers: { 'Cache-Control': 'no-store' } });
}

export function codeMatches(given: unknown): boolean {
  const expected = process.env.ACCESS_CODE ?? '';
  if (!expected) return process.env.NODE_ENV !== 'production'; // 로컬 개발에서만 코드 없이 허용
  if (typeof given !== 'string') return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** 크기 제한, JSON 파싱, 접근 코드, API 키를 확인한다. 문제가 있으면 Response 를 돌려준다 */
export async function readRequest<T extends { accessCode?: unknown }>(req: Request): Promise<T | Response> {
  const raw = await req.text();
  if (Buffer.byteLength(raw) > MAX_BODY_BYTES) return fail(413, 'too_large');
  let body: T;
  try {
    body = JSON.parse(raw);
  } catch {
    return fail(400, 'bad_json');
  }
  if (!codeMatches(body.accessCode)) return fail(401, 'bad_code');
  if (!process.env.ANTHROPIC_API_KEY) return fail(500, 'not_configured');
  return body;
}

export class LlmError extends Error {
  constructor(
    public status: number,
    public code: string,
  ) {
    super(code);
  }
}

/**
 * 도구 하나를 강제로 쓰게 해서 JSON 을 받는다. 검증에 실패하면 한 번 더 시도한다.
 */
export async function callTool<T>(opts: {
  model: string;
  maxTokens: number;
  system: string;
  user: string;
  toolName: string;
  toolDescription: string;
  inputSchema: Record<string, unknown>;
  parse: (input: unknown) => T | null;
}): Promise<T> {
  const client = new Anthropic();
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await client.messages.create({
        model: opts.model,
        max_tokens: opts.maxTokens,
        system: opts.system,
        messages: [{ role: 'user', content: opts.user }],
        tools: [
          {
            name: opts.toolName,
            description: opts.toolDescription,
            input_schema: opts.inputSchema as Anthropic.Tool['input_schema'],
          },
        ],
        tool_choice: { type: 'tool', name: opts.toolName },
      });
      const block = res.content.find((c) => c.type === 'tool_use');
      if (!block || block.type !== 'tool_use') continue;
      const parsed = opts.parse(block.input);
      if (parsed !== null) return parsed;
    } catch (e) {
      const status = e instanceof Anthropic.APIError ? e.status : undefined;
      if (status === 401 || status === 403) throw new LlmError(500, 'api_key_invalid');
      if (status === 429) throw new LlmError(429, 'rate_limited');
      if (attempt === 1) throw new LlmError(502, 'llm_error');
    }
  }
  throw new LlmError(502, 'invalid_output');
}

export function handleLlmError(e: unknown) {
  if (e instanceof LlmError) return fail(e.status, e.code);
  return fail(500, 'server_error', (e as Error)?.name);
}
