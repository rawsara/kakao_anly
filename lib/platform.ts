import type { AiPayload } from './analyze';
import type { AiReport } from './reportSchema';

export interface SaveFile {
  name: string;
  blob: Blob;
}

/**
 * 실행 환경마다 달라지는 부분.
 * 기본값은 웹앱(Next.js + /api/analyze). Claude 아티팩트 빌드(artifact/main.tsx)는 시작할 때 바꿔 끼운다.
 */
export interface Platform {
  /** 접근 코드 입력을 보여줄지 */
  needsAccessCode: boolean;
  /** 올리기 화면의 "AI에 보내요" 안내 문구 */
  aiPrivacyLine: string;
  /** AI 리포트 요청. 실패하면 AnalyzeError(code) 를 던진다. onProgress 로 진행 문구를 알린다 */
  requestAi: ((payload: AiPayload, accessCode: string, onProgress: (stage: string) => void) => Promise<AiReport>) | null;
  /** 대화 전체를 구간별로 먼저 읽고 기억 노트를 만드는지 (AI 호출이 여러 번 일어난다) */
  memoryPass: boolean;
  /** 파일 저장 */
  saveFiles: (files: SaveFile[]) => Promise<void>;
  /** 모바일 공유 시트를 쓸 수 있는지 */
  shareEnabled: boolean;
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export const platform: Platform = {
  needsAccessCode: true,
  aiPrivacyLine: 'AI 해석을 위해 대화 일부를 이름과 전화번호 같은 정보를 가린 뒤 AI에 한 번 보내요.',
  requestAi: null, // null 이면 analyze.ts 의 기본 서버 호출을 쓴다
  memoryPass: true,
  saveFiles: async (files) => {
    for (const f of files) downloadBlob(f.blob, f.name);
  },
  shareEnabled: true,
};
