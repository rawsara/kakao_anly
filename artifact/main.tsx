/**
 * Claude 아티팩트용 진입점.
 * 서버(/api/analyze) 대신 보는 사람의 Claude 계정(sample 기능)으로 AI를 부르고,
 * 파일 저장은 아티팩트의 downloads 기능을 쓴다.
 * 긴 대화는 먼저 구간별로 읽어 "기억 노트"를 만든 뒤(1단계), 그 노트로 최종 리포트를 쓴다(2단계).
 * 빌드: npm run build:artifact → artifact-dist/index.html
 */
import { createRoot } from 'react-dom/client';
import { zipSync } from 'fflate';
import Home from '@/app/page';
import { platform, type SaveFile } from '@/lib/platform';
import { AnalyzeError, type AiPayload } from '@/lib/analyze';
import { getRelationship } from '@/lib/relationships';
import { buildMemoryPrompt, runMemoryPass } from '@/lib/memory';
import { buildSystemPrompt, buildUserMessage } from '@/lib/prompt';
import { AiReportSchema, reportJsonSchema, tidyReport, type AiReport } from '@/lib/reportSchema';

interface SampleFn {
  json: (input: string, opts?: Record<string, unknown>) => Promise<unknown>;
}
interface Downloads {
  save: (r: { filename: string; data: Blob }) => Promise<{ status: string }>;
}
declare global {
  interface Window {
    claude?: { use: (name: string) => Promise<unknown> };
  }
}

const capability = <T,>(name: string): Promise<T | null> =>
  window.claude ? (window.claude.use(name) as Promise<T | null>) : Promise.resolve(null);

const STOP_CODES = new Set(['not_granted', 'sampling_disabled', 'not_declared', 'rate_limited', 'session_expired', 'capability_disabled']);
const codeOf = (e: unknown) => (e as { code?: string })?.code ?? 'upstream_error';

async function requestAi(payload: AiPayload, onProgress: (s: string) => void): Promise<AiReport> {
  const sample = await capability<SampleFn>('sample');
  if (!sample) throw new AnalyzeError('sampling_unavailable');
  const rel = getRelationship(payload.relationshipId);
  const summary = payload.statsSummary as { affection?: unknown };
  const showAffection = rel.showAffection && !!summary.affection;

  let memories = '';
  if (payload.chunks && payload.chunks.length > 1) {
    try {
      memories = await runMemoryPass(
        payload.chunks,
        (chunk) => sample.json(buildMemoryPrompt(chunk, payload.chunks!.length, rel), { modelTier: 'quick' }),
        onProgress,
        (e) => STOP_CODES.has(codeOf(e)),
      );
    } catch (e) {
      throw new AnalyzeError(codeOf(e));
    }
  }

  onProgress(memories ? '기억 노트를 바탕으로 리포트 쓰는 중' : 'AI가 대화를 읽는 중');
  const prompt =
    buildSystemPrompt(rel, showAffection, 'json', !!memories) +
    '\n\n' +
    buildUserMessage(payload.statsSummary, payload.excerpts, payload.customRequest, memories) +
    '\n\n[출력 형식]\n아래 JSON 스키마를 따르는 JSON 객체 하나만 답한다. 각 필드 설명의 글자 수와 개수를 지킨다.\n' +
    JSON.stringify(reportJsonSchema());

  let value: unknown;
  try {
    value = await sample.json(prompt, { modelTier: 'default' });
  } catch (e) {
    throw new AnalyzeError(codeOf(e));
  }
  const parsed = AiReportSchema.safeParse(value);
  if (!parsed.success) throw new AnalyzeError('invalid_output');
  return tidyReport(parsed.data);
}

async function saveFiles(files: SaveFile[]) {
  const downloads = await capability<Downloads>('downloads');
  if (!downloads) throw new Error('downloads_unavailable');
  let filename: string;
  let data: Blob;
  if (files.length === 1) {
    filename = files[0].name;
    data = files[0].blob;
  } else {
    // 여러 장은 zip 하나로 (저장 확인 창이 한 번만 뜨게)
    const entries: Record<string, Uint8Array> = {};
    for (const f of files) entries[f.name] = new Uint8Array(await f.blob.arrayBuffer());
    filename = '카톡리포트_카드.zip';
    data = new Blob([zipSync(entries, { level: 0 }) as BlobPart], { type: 'application/zip' });
  }
  try {
    await downloads.save({ filename, data });
  } catch (e) {
    if ((e as { code?: string })?.code === 'declined') return; // 사용자가 취소함
    throw e;
  }
}

platform.needsAccessCode = false;
platform.shareEnabled = false;
platform.aiPrivacyLine =
  'AI 해석은 이 페이지를 보는 사람의 Claude 계정으로 요청돼요. 대화 일부를 이름과 전화번호 같은 정보를 가린 뒤 한 번 보내요.';
platform.requestAi = (payload, _code, onProgress) => requestAi(payload, onProgress);
platform.memoryPass = true;
platform.saveFiles = saveFiles;

createRoot(document.getElementById('root')!).render(<Home />);
