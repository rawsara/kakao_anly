import { z } from 'zod';
import { getRelationship } from '@/lib/relationships';
import { CHUNK_CHARS, MemoryNoteSchema, buildMemoryPrompt } from '@/lib/memory';
import { DEFAULT_MEMORY_MODEL, callTool, fail, handleLlmError, ok, readRequest } from '@/lib/server/llm';

export const maxDuration = 60;

interface Body {
  accessCode?: unknown;
  relationshipId?: unknown;
  total?: unknown;
  chunk?: unknown;
}

const ChunkSchema = z.object({
  index: z.number().int().min(0).max(50),
  from: z.string().max(20),
  to: z.string().max(20),
  text: z.string().min(1).max(CHUNK_CHARS + 2000),
});

/** 1단계: 대화 한 구간을 읽고 기억 노트를 만든다 */
export async function POST(req: Request) {
  const body = await readRequest<Body>(req);
  if (body instanceof Response) return body;
  const chunk = ChunkSchema.safeParse(body.chunk);
  if (!chunk.success) return fail(400, 'bad_request');
  const total = Math.min(50, Math.max(1, Number(body.total) || 1));
  const relationship = getRelationship(String(body.relationshipId ?? 'other'));

  try {
    const note = await callTool({
      model: process.env.ANTHROPIC_MEMORY_MODEL || DEFAULT_MEMORY_MODEL,
      maxTokens: 2000,
      system: '너는 카카오톡 대화의 기억 노트를 만드는 도우미다. 결과는 save_memory 도구로만 제출한다.',
      user: buildMemoryPrompt(chunk.data, total, relationship),
      toolName: 'save_memory',
      toolDescription: '대화 한 구간의 기억 노트를 저장한다.',
      inputSchema: (() => {
        const s = z.toJSONSchema(MemoryNoteSchema) as Record<string, unknown>;
        delete s.$schema;
        return s;
      })(),
      parse: (input) => {
        const r = MemoryNoteSchema.safeParse(input);
        return r.success ? r.data : null;
      },
    });
    return ok({ note });
  } catch (e) {
    return handleLlmError(e);
  }
}
