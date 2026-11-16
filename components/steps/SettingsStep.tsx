'use client';

import { useMemo, useState } from 'react';
import type { AnalysisSettings, ParsedChat } from '@/lib/types';
import { RELATIONSHIPS, getRelationship, sizeWarning } from '@/lib/relationships';
import { dayKey } from '@/lib/stats';
import { platform } from '@/lib/platform';

type PeriodId = 'all' | '3m' | '1y' | 'custom';
const PERIODS: { id: PeriodId; label: string }[] = [
  { id: 'all', label: '전체' },
  { id: '3m', label: '최근 3개월' },
  { id: '1y', label: '최근 1년' },
  { id: 'custom', label: '직접 지정' },
];

function startOf(dateStr: string) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d).getTime();
}
function endOf(dateStr: string) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d, 23, 59, 59, 999).getTime();
}
function monthsBefore(ts: number, months: number) {
  const d = new Date(ts);
  return new Date(d.getFullYear(), d.getMonth() - months, d.getDate()).getTime();
}
const fmt = (ts: number) => dayKey(ts).replace(/-/g, '.');

export interface SubmitPayload {
  settings: AnalysisSettings;
  accessCode: string;
}

export default function SettingsStep({
  chat,
  initialCode,
  initialSettings,
  codeError,
  onSubmit,
  onBack,
}: {
  chat: ParsedChat;
  initialCode: string;
  /** 접근 코드가 틀려 돌아왔을 때 이전 선택을 그대로 보여준다 */
  initialSettings: AnalysisSettings | null;
  codeError: string | null;
  onSubmit: (p: SubmitPayload) => void;
  onBack: () => void;
}) {
  const real = useMemo(() => chat.messages.filter((m) => m.type !== 'system'), [chat]);
  const first = real[0]?.ts ?? 0;
  const last = real[real.length - 1]?.ts ?? 0;
  const speakerCount = chat.participants.length;

  const init = initialSettings;
  const [relationshipId, setRelationshipId] = useState(
    init?.relationshipId ?? (speakerCount === 2 ? 'friend_1on1' : 'friends_group'),
  );
  const [me, setMe] = useState<string>(init?.me ?? '');
  const [period, setPeriod] = useState<PeriodId>(init ? 'custom' : 'all');
  const [customFrom, setCustomFrom] = useState(dayKey(init?.from ?? first));
  const [customTo, setCustomTo] = useState(dayKey(init?.to ?? last));
  const [customRequest, setCustomRequest] = useState(init?.customRequest ?? '');
  const [anonymize, setAnonymize] = useState(init?.anonymize ?? false);
  const [accessCode, setAccessCode] = useState(initialCode);

  const range = useMemo(() => {
    if (period === '3m') return { from: Math.max(first, monthsBefore(last, 3)), to: last };
    if (period === '1y') return { from: Math.max(first, monthsBefore(last, 12)), to: last };
    if (period === 'custom') return { from: startOf(customFrom), to: endOf(customTo) };
    return { from: first, to: last };
  }, [period, first, last, customFrom, customTo]);

  const inRange = useMemo(() => real.filter((m) => m.ts >= range.from && m.ts <= range.to).length, [real, range]);
  const relationship = getRelationship(relationshipId);
  const warning = sizeWarning(relationship, speakerCount);
  const failRatio = chat.totalLines ? chat.failedLines / chat.totalLines : 0;
  const rangeInvalid = range.from > range.to || inRange === 0;

  return (
    <div className="mx-auto max-w-[640px] px-5 pb-24 pt-10">
      <button type="button" onClick={onBack} className="text-[15px] text-sub hover:text-ink">
        ‹ 다른 파일 고르기
      </button>

      <section className="mt-5 rounded-[16px] bg-surface px-5 py-5">
        <h1 className="text-[24px] font-extrabold leading-snug tracking-[-0.01em]">{chat.roomName}</h1>
        <dl className="num mt-4 grid grid-cols-3 gap-3 text-[14px]">
          <div>
            <dt className="text-sub">기간</dt>
            <dd className="mt-0.5 font-semibold">
              {fmt(first)}
              <br />~ {fmt(last)}
            </dd>
          </div>
          <div>
            <dt className="text-sub">참여자</dt>
            <dd className="mt-0.5 font-semibold">{speakerCount}명</dd>
          </div>
          <div>
            <dt className="text-sub">메시지</dt>
            <dd className="mt-0.5 font-semibold">{real.length.toLocaleString()}개</dd>
          </div>
        </dl>
        {(chat.sourceFiles ?? 1) > 1 && (
          <p className="num mt-4 text-[13.5px] text-sub">
            파일 {chat.sourceFiles}개를 하나로 합쳤어요.
            {chat.duplicates ? ` 겹치는 메시지 ${chat.duplicates.toLocaleString()}개는 한 번만 셌어요.` : ''}
          </p>
        )}
        {chat.skippedFiles && chat.skippedFiles.length > 0 && (
          <p className="mt-2 text-[13.5px] text-sub">
            카카오톡 대화 형식이 아니라서 건너뛴 파일: {chat.skippedFiles.slice(0, 5).join(', ')}
            {chat.skippedFiles.length > 5 ? ` 외 ${chat.skippedFiles.length - 5}개` : ''}
          </p>
        )}
        {failRatio > 0.01 && (
          <p className="mt-4 text-[13.5px] text-sub">
            {(failRatio * 100).toFixed(1)}%의 줄을 읽지 못했어요. 결과가 조금 부정확할 수 있어요.
          </p>
        )}
      </section>

      <form
        className="mt-8 space-y-9"
        onSubmit={(e) => {
          e.preventDefault();
          if (rangeInvalid) return;
          onSubmit({
            settings: {
              relationshipId,
              me: me || null,
              from: range.from,
              to: range.to,
              customRequest: customRequest.trim(),
              anonymize,
            },
            accessCode: accessCode.trim(),
          });
        }}
      >
        <fieldset>
          <legend className="text-[17px] font-bold">어떤 사이의 톡방인가요?</legend>
          <p className="mt-1 text-[14px] text-sub">관계에 맞춰 분석 항목과 말투가 달라져요.</p>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {RELATIONSHIPS.map((r) => {
              const on = r.id === relationshipId;
              return (
                <label
                  key={r.id}
                  className={`cursor-pointer rounded-[10px] border px-3.5 py-3 transition-colors ${
                    on ? 'border-ink bg-surface' : 'border-line bg-surface/60 hover:border-faint'
                  }`}
                  style={on ? { boxShadow: `inset 4px 0 0 ${r.accent}` } : undefined}
                >
                  <input
                    type="radio"
                    name="relationship"
                    value={r.id}
                    checked={on}
                    onChange={() => setRelationshipId(r.id)}
                    className="sr-only"
                  />
                  <span className="block text-[15px] font-semibold">{r.label}</span>
                  <span className="mt-0.5 block text-[12.5px] text-sub">{r.hint}</span>
                </label>
              );
            })}
          </div>
          {warning && <p className="mt-2.5 text-[13.5px] text-sub">{warning}</p>}
        </fieldset>

        <div>
          <label htmlFor="me" className="text-[17px] font-bold">
            나는 누구인가요?
          </label>
          <p className="mt-1 text-[14px] text-sub">고르면 리포트에서 나를 표시해요. 건너뛰어도 돼요.</p>
          <select
            id="me"
            value={me}
            onChange={(e) => setMe(e.target.value)}
            className="mt-3 w-full rounded-[10px] border border-line bg-surface px-3.5 py-3 text-[15px]"
          >
            <option value="">선택 안 함</option>
            {chat.participants.slice(0, 100).map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>

        <fieldset>
          <legend className="text-[17px] font-bold">분석 기간</legend>
          <div className="mt-3 grid grid-cols-4 overflow-hidden rounded-[10px] border border-line bg-surface">
            {PERIODS.map((p, i) => (
              <label
                key={p.id}
                className={`cursor-pointer px-1 py-2.5 text-center text-[14px] ${i ? 'border-l border-line' : ''} ${
                  period === p.id ? 'bg-ink font-semibold text-white' : 'hover:bg-paper'
                }`}
              >
                <input
                  type="radio"
                  name="period"
                  className="sr-only"
                  checked={period === p.id}
                  onChange={() => setPeriod(p.id)}
                />
                {p.label}
              </label>
            ))}
          </div>
          {period === 'custom' && (
            <div className="mt-3 flex items-center gap-2 text-[15px]">
              <input
                type="date"
                aria-label="시작일"
                value={customFrom}
                min={dayKey(first)}
                max={dayKey(last)}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="min-w-0 flex-1 rounded-[10px] border border-line bg-surface px-3 py-2.5"
              />
              <span className="text-sub">~</span>
              <input
                type="date"
                aria-label="종료일"
                value={customTo}
                min={dayKey(first)}
                max={dayKey(last)}
                onChange={(e) => setCustomTo(e.target.value)}
                className="min-w-0 flex-1 rounded-[10px] border border-line bg-surface px-3 py-2.5"
              />
            </div>
          )}
          <p className="num mt-2.5 text-[13.5px] text-sub">
            {rangeInvalid ? '이 기간에는 메시지가 없어요.' : `이 기간의 메시지 ${inRange.toLocaleString()}개를 분석해요.`}
          </p>
        </fieldset>

        <div>
          <label htmlFor="req" className="text-[17px] font-bold">
            더 알고 싶은 게 있나요?
          </label>
          <p className="mt-1 text-[14px] text-sub">적어 주시면 리포트 끝에 따로 답해 드려요. 비워 둬도 돼요.</p>
          <textarea
            id="req"
            value={customRequest}
            maxLength={200}
            rows={3}
            onChange={(e) => setCustomRequest(e.target.value)}
            placeholder="예: 우리 중에 누가 제일 분위기 메이커야?"
            className="mt-3 w-full resize-none rounded-[10px] border border-line bg-surface px-3.5 py-3 text-[15px] leading-relaxed placeholder:text-faint"
          />
          <p className="num mt-1 text-right text-[12.5px] text-faint">{customRequest.length}/200</p>
        </div>

        <label className="flex cursor-pointer items-start gap-3">
          <input
            type="checkbox"
            checked={anonymize}
            onChange={(e) => setAnonymize(e.target.checked)}
            className="mt-1 size-[18px] accent-ink"
          />
          <span>
            <span className="block text-[16px] font-semibold">이름 가리기</span>
            <span className="block text-[14px] text-sub">리포트와 공유 카드에 실명 대신 참여자 A, B로 표시해요.</span>
          </span>
        </label>

        {platform.needsAccessCode && (
        <div>
          <label htmlFor="code" className="text-[17px] font-bold">
            접근 코드
          </label>
          <p className="mt-1 text-[14px] text-sub">만든 사람에게 받은 코드를 입력하세요.</p>
          <input
            id="code"
            type="password"
            autoComplete="off"
            value={accessCode}
            onChange={(e) => setAccessCode(e.target.value)}
            aria-invalid={!!codeError}
            className={`mt-3 w-full rounded-[10px] border bg-surface px-3.5 py-3 text-[15px] ${
              codeError ? 'border-danger' : 'border-line'
            }`}
          />
          {codeError && (
            <p role="alert" className="mt-2 text-[13.5px] text-danger">
              {codeError}
            </p>
          )}
        </div>
        )}

        <button
          type="submit"
          disabled={rangeInvalid}
          className="w-full rounded-[10px] bg-ink px-5 py-4 text-[17px] font-bold text-white transition-opacity hover:opacity-90 disabled:opacity-40"
        >
          리포트 만들기
        </button>
      </form>
    </div>
  );
}
