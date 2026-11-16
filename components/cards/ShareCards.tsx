'use client';

import { useMemo, useRef, useState } from 'react';
import type { LocalResult } from '@/lib/analyze';
import type { AiReport } from '@/lib/reportSchema';
import { getRelationship, type Relationship } from '@/lib/relationships';
import { BarList, Heatmap } from '@/components/charts/Charts';
import { WEEKDAY_NAMES, fmtDate, fmtHour, n } from '@/lib/format';
import { dayKey } from '@/lib/stats';
import { CARD_H, CARD_W, canShareFiles, cardFileName, cardToBlob, saveFiles, shareFiles } from '@/lib/export';

function Frame({ rel, title, children }: { rel: Relationship; title?: string; children: React.ReactNode }) {
  return (
    <div
      className="relative flex flex-col bg-paper text-ink"
      style={{ width: CARD_W, height: CARD_H, padding: '110px 96px 90px', ['--accent' as string]: rel.accent, ['--accent-soft' as string]: rel.accentSoft }}
    >
      <p className="text-[34px] font-semibold" style={{ color: rel.accent }}>
        {rel.label} 리포트
      </p>
      {title && <h2 className="mt-4 text-[76px] font-extrabold leading-[1.15] tracking-[-0.02em]">{title}</h2>}
      <div className="flex min-h-0 flex-1 flex-col">{children}</div>
      <div className="flex items-end justify-between border-t-2 border-line pt-8 text-[30px]">
        <span className="font-extrabold">톡방 리포트</span>
        <span className="text-faint">재미로 보는 분석</span>
      </div>
    </div>
  );
}

function buildCards(result: LocalResult, report: AiReport | null) {
  const { stats, affection, display, settings } = result;
  const rel = getRelationship(settings.relationshipId);
  const name = (raw: string) => display[raw] ?? raw;
  const cards: { key: string; label: string; node: React.ReactNode }[] = [];

  cards.push({
    key: 'cover',
    label: '표지',
    node: (
      <Frame rel={rel}>
        <h1 className="mt-10 text-[116px] font-extrabold leading-[1.08] tracking-[-0.03em]">{report?.roomTitle ?? result.roomName}</h1>
        {report && <p className="mt-6 text-[40px] text-sub">{result.roomName}</p>}
        <div className="mt-auto mb-16">
          <p className="num text-[200px] font-extrabold leading-none tracking-[-0.03em]" style={{ color: rel.accent }}>
            {n(stats.totalMessages)}
          </p>
          <p className="mt-4 text-[40px] font-semibold">개의 메시지</p>
          <p className="num mt-3 text-[36px] text-sub">
            {fmtDate(dayKey(stats.from))} ~ {fmtDate(dayKey(stats.to))}
          </p>
          {report?.oneLiner && (
            <p className="bubble-right ml-auto mt-14 w-fit max-w-[90%] rounded-[36px] bg-bubble px-12 py-9 text-[44px] font-semibold leading-snug">
              {report.oneLiner}
            </p>
          )}
        </div>
      </Frame>
    ),
  });

  cards.push({
    key: 'talk',
    label: '발화량',
    node: (
      <Frame rel={rel} title="누가 제일 많이 말했나">
        <div className="my-auto">
          {stats.speakers[0] && (
            <p className="mb-20 text-[64px] font-extrabold leading-tight">
              {name(stats.speakers[0].name)}
              <span className="num block text-[180px] leading-none tracking-[-0.03em]" style={{ color: rel.accent }}>
                {Math.round(stats.speakers[0].share * 100)}%
              </span>
            </p>
          )}
          <BarList
            size="lg"
            items={stats.speakers.slice(0, 6).map((s) => ({ label: name(s.name), value: s.messages, note: `${Math.round(s.share * 100)}%` }))}
          />
          {stats.speakers.length > 6 && <p className="mt-8 text-[34px] text-sub">외 {stats.speakers.length - 6}명</p>}
        </div>
      </Frame>
    ),
  });

  cards.push({
    key: 'time',
    label: '시간',
    node: (
      <Frame rel={rel} title="우리가 제일 시끄러운 때">
        <div className="my-auto">
          <p className="text-[120px] font-extrabold leading-[1.1] tracking-[-0.02em]" style={{ color: rel.accent }}>
            {WEEKDAY_NAMES[stats.peakWeekday]}요일
            <br />
            {fmtHour(stats.peakHour)}
          </p>
          <div className="mt-20 rounded-[32px] bg-surface p-10">
            <Heatmap data={stats.heatmap} compact />
          </div>
        </div>
      </Frame>
    ),
  });

  if (report && report.topics.length) {
    cards.push({
      key: 'topics',
      label: '주제',
      node: (
        <Frame rel={rel} title="주로 하는 얘기">
          <ul className="my-auto space-y-14">
            {report.topics.slice(0, 4).map((t) => (
              <li key={t.name}>
                <div className="flex items-baseline justify-between gap-6">
                  <span className="text-[60px] font-extrabold">{t.name}</span>
                  <span className="num text-[60px] font-extrabold" style={{ color: rel.accent }}>
                    {t.percent}%
                  </span>
                </div>
                <span className="mt-5 block h-5 rounded-[4px] bg-line/60">
                  <span className="block h-full rounded-[4px] bg-accent" style={{ width: `${t.percent}%` }} />
                </span>
              </li>
            ))}
          </ul>
        </Frame>
      ),
    });
  }

  if (report && report.timeline.length >= 3) {
    cards.push({
      key: 'timeline',
      label: '흐름',
      node: (
        <Frame rel={rel} title="우리 대화의 흐름">
          <ol className="my-auto ml-3 border-l-4 border-line">
            {report.timeline.slice(0, 6).map((t, i) => (
              <li key={i} className="relative pb-14 pl-14 last:pb-0">
                <span className="absolute -left-[18px] top-[14px] size-8 rounded-full border-[6px] border-paper" style={{ background: rel.accent }} />
                <p className="num text-[34px] font-bold" style={{ color: rel.accent }}>
                  {t.when}
                </p>
                <p className="mt-2 text-[46px] font-semibold leading-snug">{t.what}</p>
              </li>
            ))}
          </ol>
        </Frame>
      ),
    });
  }

  if (report) {
    report.speakers.slice(0, 6).forEach((sp) => {
      const st = stats.speakers.find((s) => name(s.name) === sp.alias);
      cards.push({
        key: 'member-' + sp.alias,
        label: sp.alias,
        node: (
          <Frame rel={rel}>
            <div className="my-auto">
              <p className="text-[48px] font-semibold text-sub">{sp.alias}</p>
              <h2 className="mt-4 text-[112px] font-extrabold leading-[1.1] tracking-[-0.025em]">{sp.nickname}</h2>
              <ul className="mt-12 flex flex-wrap gap-4">
                {sp.traits.map((t) => (
                  <li key={t} className="rounded-full px-8 py-3 text-[40px] font-bold" style={{ background: rel.accentSoft, color: rel.accent }}>
                    {t}
                  </li>
                ))}
              </ul>
              {sp.signaturePhrases[0] && (
                <p className="bubble-left ml-3 mt-16 w-fit rounded-[36px] bg-surface px-12 py-8 text-[52px] font-semibold">
                  {sp.signaturePhrases[0]}
                </p>
              )}
              {st && (
                <p className="num mt-16 text-[36px] text-sub">
                  메시지 {n(st.messages)}개, 전체의 {Math.round(st.share * 100)}%
                </p>
              )}
            </div>
          </Frame>
        ),
      });
    });
  }

  if (report && report.awards.length) {
    cards.push({
      key: 'awards',
      label: '어워드',
      node: (
        <Frame rel={rel} title="올해의 톡방 어워드">
          <ul className="my-auto space-y-8">
            {report.awards.slice(0, 4).map((a) => (
              <li key={a.title + a.alias} className="rounded-[32px] bg-surface px-12 py-10" style={{ boxShadow: `inset 0 8px 0 ${rel.accent}` }}>
                <p className="text-[36px] font-bold" style={{ color: rel.accent }}>
                  {a.title}
                </p>
                <p className="mt-2 text-[64px] font-extrabold">{a.alias}</p>
              </li>
            ))}
          </ul>
        </Frame>
      ),
    });
  }

  if (affection) {
    cards.push({
      key: 'affection',
      label: '관심도',
      node: (
        <Frame rel={rel} title="관심도 지수">
          <div className="my-auto">
            <div className="flex items-end justify-between">
              <div>
                <p className="text-[44px] font-semibold">{name(affection.nameA)}</p>
                <p className="num text-[200px] font-extrabold leading-none" style={{ color: rel.accent }}>
                  {affection.scoreA}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[44px] font-semibold">{name(affection.nameB)}</p>
                <p className="num text-[200px] font-extrabold leading-none">{affection.scoreB}</p>
              </div>
            </div>
            <div className="mt-12 flex h-8 overflow-hidden rounded-[6px]">
              <span style={{ width: `${affection.scoreA}%`, background: rel.accent }} />
              <span className="bg-ink" style={{ width: `${affection.scoreB}%` }} />
            </div>
            <p className="mt-14 text-[52px] font-extrabold">
              {affection.verdict === 'balanced' ? '거의 비슷해요' : `${name(affection.verdict)} 쪽이 조금 더 적극적`}
            </p>
            <p className="mt-6 text-[32px] leading-relaxed text-sub">
              먼저 말 걸기, 답장 속도, 질문, 애정 표현 같은 대화 패턴으로 계산했어요. 마음의 크기를 뜻하지 않아요.
            </p>
          </div>
        </Frame>
      ),
    });
  }

  if (report?.closingLine) {
    cards.push({
      key: 'closing',
      label: '마무리',
      node: (
        <Frame rel={rel}>
          <div className="my-auto">
            <p className="bubble-left ml-3 w-fit max-w-[92%] rounded-[40px] bg-surface px-14 py-12 text-[64px] font-extrabold leading-[1.3]">
              {report.closingLine}
            </p>
          </div>
        </Frame>
      ),
    });
  }

  return cards;
}

const PREVIEW_W = 280;
const SCALE = PREVIEW_W / CARD_W;

export default function ShareCards({ result, report }: { result: LocalResult; report: AiReport | null }) {
  const cards = useMemo(() => buildCards(result, report), [result, report]);
  const refs = useRef<(HTMLDivElement | null)[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const shareable = useMemo(() => canShareFiles(), []);

  async function run(label: string, fn: () => Promise<void>) {
    setBusy(label);
    setError(null);
    try {
      await fn();
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setError('이미지를 만들지 못했어요. 다시 시도해 주세요.');
    } finally {
      setBusy(null);
    }
  }

  const blobOf = (i: number) => cardToBlob(refs.current[i]!);

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={!!busy}
          onClick={() =>
            run('all', async () => {
              const files = [];
              for (let i = 0; i < cards.length; i++) files.push({ name: cardFileName(i), blob: await blobOf(i) });
              await saveFiles(files);
            })
          }
          className="rounded-[10px] bg-ink px-4 py-2.5 text-[15px] font-bold text-white disabled:opacity-50"
        >
          {busy === 'all' ? '저장하는 중…' : `카드 ${cards.length}장 모두 저장`}
        </button>
        {shareable && (
          <button
            type="button"
            disabled={!!busy}
            onClick={() =>
              run('share', async () => {
                const files: File[] = [];
                for (let i = 0; i < cards.length; i++) files.push(new File([await blobOf(i)], cardFileName(i), { type: 'image/png' }));
                await shareFiles(files);
              })
            }
            className="rounded-[10px] border border-ink px-4 py-2.5 text-[15px] font-bold disabled:opacity-50"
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

      <div className="-mx-5 mt-5 flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 pb-4">
        {cards.map((c, i) => (
          <div key={c.key} className="shrink-0 snap-start">
            <div
              className="overflow-hidden rounded-[12px] shadow-[0_0_0_1px_var(--color-line)]"
              style={{ width: PREVIEW_W, height: CARD_H * SCALE }}
            >
              <div style={{ transform: `scale(${SCALE})`, transformOrigin: 'top left', width: CARD_W, height: CARD_H }}>
                <div ref={(el) => void (refs.current[i] = el)}>{c.node}</div>
              </div>
            </div>
            <div className="mt-2 flex items-center justify-between text-[14px]">
              <span className="text-sub">
                {i + 1}. {c.label}
              </span>
              <button
                type="button"
                disabled={!!busy}
                onClick={() => run('one-' + i, async () => saveFiles([{ name: cardFileName(i), blob: await blobOf(i) }]))}
                className="font-semibold underline-offset-4 hover:underline disabled:opacity-50"
              >
                {busy === 'one-' + i ? '저장 중…' : '이 카드 저장'}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
