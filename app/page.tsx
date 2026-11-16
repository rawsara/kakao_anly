'use client';

import { useRef, useState } from 'react';
import type { AnalysisSettings, ParsedChat } from '@/lib/types';
import UploadStep from '@/components/steps/UploadStep';
import SettingsStep, { type SubmitPayload } from '@/components/steps/SettingsStep';
import LoadingStep from '@/components/steps/LoadingStep';
import Report, { type AiState } from '@/components/report/Report';
import ShareCards from '@/components/cards/ShareCards';
import {
  AnalyzeError,
  errorMessage,
  localizeReport,
  prepareAnalysis,
  requestAiReport,
  type LocalResult,
} from '@/lib/analyze';
import { canShareFiles, reportToPdfBlob, reportToPngBlobs, saveFiles, shareFiles } from '@/lib/export';

type Step = 'upload' | 'settings' | 'loading' | 'report';

/**
 * 모든 데이터는 이 컴포넌트의 상태(메모리)에만 있다.
 * localStorage, sessionStorage, IndexedDB, 쿠키를 쓰지 않는다.
 */
export default function Home() {
  const [step, setStep] = useState<Step>('upload');
  const [chat, setChat] = useState<ParsedChat | null>(null);
  const [result, setResult] = useState<LocalResult | null>(null);
  const [ai, setAi] = useState<AiState>({ status: 'loading' });
  const [stage, setStage] = useState('');
  const [accessCode, setAccessCode] = useState('');
  const [codeError, setCodeError] = useState<string | null>(null);
  const [lastSettings, setLastSettings] = useState<AnalysisSettings | null>(null);

  function resetAll() {
    setChat(null);
    setResult(null);
    setAi({ status: 'loading' });
    setAccessCode('');
    setCodeError(null);
    setLastSettings(null);
    setStep('upload');
    window.scrollTo(0, 0);
  }

  async function fetchAi(local: LocalResult, code: string): Promise<'ok' | 'bad_code' | 'error'> {
    try {
      const report = await requestAiReport(local.payload!, code, setStage);
      setAi({ status: 'ok', report: localizeReport(report, local.displayByAlias) });
      return 'ok';
    } catch (e) {
      const errCode = e instanceof AnalyzeError ? e.code : 'network';
      if (errCode === 'bad_code') return 'bad_code';
      setAi({ status: 'error', message: errorMessage(errCode), canRetry: errCode !== 'too_large' });
      return 'error';
    }
  }

  async function handleSubmit({ settings, accessCode: code }: SubmitPayload) {
    if (!chat) return;
    setAccessCode(code);
    setLastSettings(settings);
    setCodeError(null);
    setStep('loading');
    setStage('통계 계산 중');
    await new Promise((r) => setTimeout(r, 30)); // 화면이 먼저 바뀌게

    const local = prepareAnalysis(chat, settings);
    setResult(local);

    if (local.aiSkipReason || !local.payload) {
      setAi({ status: 'skipped', message: local.aiSkipReason ?? '' });
      setChat(null); // 원본 대화 버리기
      setStep('report');
      return;
    }

    setStage(local.payload.chunks?.length ? '대화를 구간별로 읽을 준비 중' : 'AI가 대화를 읽는 중');
    const outcome = await fetchAi(local, code);
    if (outcome === 'bad_code') {
      setCodeError(errorMessage('bad_code'));
      setResult(null);
      setStep('settings');
      return;
    }
    setChat(null); // 원본 대화 버리기
    setStep('report');
    window.scrollTo(0, 0);
  }

  async function retryAi() {
    if (!result?.payload) return;
    setAi({ status: 'loading' });
    const outcome = await fetchAi(result, accessCode);
    if (outcome === 'bad_code') setAi({ status: 'error', message: errorMessage('bad_code'), canRetry: false });
  }

  if (step === 'upload') {
    return (
      <UploadStep
        onParsed={(c) => {
          setChat(c);
          setLastSettings(null);
          setStep('settings');
          window.scrollTo(0, 0);
        }}
      />
    );
  }
  if (step === 'settings' && chat) {
    return (
      <SettingsStep chat={chat} initialCode={accessCode} initialSettings={lastSettings} codeError={codeError} onSubmit={handleSubmit} onBack={resetAll} />
    );
  }
  if (step === 'loading') return <LoadingStep stage={stage} />;
  if (step === 'report' && result) {
    return <ReportView result={result} ai={ai} onRetry={retryAi} onReset={resetAll} />;
  }
  return <UploadStep onParsed={(c) => (setChat(c), setStep('settings'))} />;
}

function ReportView({
  result,
  ai,
  onRetry,
  onReset,
}: {
  result: LocalResult;
  ai: AiState;
  onRetry: () => void;
  onReset: () => void;
}) {
  const [tab, setTab] = useState<'report' | 'cards'>('report');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reportRef = useRef<HTMLDivElement>(null);
  const report = ai.status === 'ok' ? ai.report : null;

  async function run(label: string, fn: () => Promise<void>) {
    setBusy(label);
    setError(null);
    try {
      await fn();
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setError('파일을 만들지 못했어요. 다시 시도해 주세요.');
    } finally {
      setBusy(null);
    }
  }

  const savePng = () =>
    run('png', async () => {
      const blobs = await reportToPngBlobs(reportRef.current!);
      await saveFiles(blobs.map((b, i) => ({ name: blobs.length > 1 ? `카톡리포트_${i + 1}.png` : '카톡리포트.png', blob: b })));
    });
  const savePdf = () =>
    run('pdf', async () => {
      await saveFiles([{ name: '카톡리포트.pdf', blob: await reportToPdfBlob(reportRef.current!) }]);
    });
  const share = () =>
    run('share', async () => {
      const blobs = await reportToPngBlobs(reportRef.current!);
      await shareFiles(blobs.map((b, i) => new File([b], `카톡리포트_${i + 1}.png`, { type: 'image/png' })));
    });

  const tabBtn = (id: 'report' | 'cards', label: string) => (
    <button
      type="button"
      onClick={() => setTab(id)}
      aria-pressed={tab === id}
      className={`px-4 py-2.5 text-[15px] ${tab === id ? 'bg-ink font-bold text-white' : 'bg-surface hover:bg-paper'}`}
    >
      {label}
    </button>
  );

  return (
    <div className="pb-24">
      <div className="sticky top-0 z-10 border-b border-line bg-paper/95 backdrop-blur">
        <div className="mx-auto flex max-w-[720px] flex-wrap items-center justify-between gap-2 px-5 py-3 sm:px-8">
          <div className="flex overflow-hidden rounded-[10px] border border-line">
            {tabBtn('report', '리포트')}
            {tabBtn('cards', '공유 카드')}
          </div>
          <button type="button" onClick={onReset} className="text-[14px] font-semibold text-sub hover:text-ink">
            모두 지우기
          </button>
        </div>
      </div>

      {tab === 'report' ? (
        <>
          <div className="mx-auto max-w-[720px] px-5 pt-5 sm:px-8">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={!!busy || ai.status === 'loading'}
                onClick={savePng}
                className="rounded-[10px] bg-ink px-4 py-2.5 text-[15px] font-bold text-white disabled:opacity-50"
              >
                {busy === 'png' ? '만드는 중…' : '이미지로 저장'}
              </button>
              <button
                type="button"
                disabled={!!busy || ai.status === 'loading'}
                onClick={savePdf}
                className="rounded-[10px] border border-ink bg-surface px-4 py-2.5 text-[15px] font-bold disabled:opacity-50"
              >
                {busy === 'pdf' ? '만드는 중…' : 'PDF로 저장'}
              </button>
              {canShareFiles() && (
                <button
                  type="button"
                  disabled={!!busy}
                  onClick={share}
                  className="rounded-[10px] border border-line bg-surface px-4 py-2.5 text-[15px] font-bold disabled:opacity-50"
                >
                  {busy === 'share' ? '준비하는 중…' : '공유하기'}
                </button>
              )}
            </div>
            {error && (
              <p role="alert" className="mt-3 text-[14px] text-danger">
                {error}
              </p>
            )}
          </div>
          <Report ref={reportRef} result={result} ai={ai} onRetry={onRetry} />
        </>
      ) : (
        <div className="mx-auto max-w-[720px] px-5 pt-6 sm:px-8">
          <h2 className="text-[22px] font-extrabold">공유 카드</h2>
          <p className="mt-1 text-[14.5px] text-sub">인스타그램 스토리 크기(1080×1920)로 저장돼요. 마음에 드는 카드만 골라 저장해도 돼요.</p>
          <div className="mt-5">
            <ShareCards result={result} report={report} />
          </div>
        </div>
      )}
    </div>
  );
}
