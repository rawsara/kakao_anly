'use client';

import { forwardRef } from 'react';
import type { LocalResult } from '@/lib/analyze';
import type { AiReport } from '@/lib/reportSchema';
import { getRelationship } from '@/lib/relationships';
import { BarList, Heatmap, LineTrend } from '@/components/charts/Charts';
import { WEEKDAY_NAMES, fmtDate, fmtDateShort, fmtHour, fmtReply, n, pct } from '@/lib/format';
import { dayKey } from '@/lib/stats';

export type AiState =
  | { status: 'ok'; report: AiReport }
  | { status: 'error'; message: string; canRetry: boolean }
  | { status: 'skipped'; message: string }
  | { status: 'loading' };

function Section({
  title,
  desc,
  children,
  id,
}: {
  title?: string;
  desc?: string;
  children: React.ReactNode;
  id?: string;
}) {
  return (
    <section data-export-block id={id} className="bg-paper px-5 py-8 sm:px-8">
      {title && <h2 className="text-[22px] font-extrabold tracking-[-0.01em]">{title}</h2>}
      {desc && <p className="mt-1 text-[14.5px] text-sub">{desc}</p>}
      <div className={title ? 'mt-5' : ''}>{children}</div>
    </section>
  );
}

function Panel({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <div className={`rounded-[14px] bg-surface px-5 py-5 ${className}`}>{children}</div>;
}

function Figure({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-[12px] bg-surface px-4 py-4">
      <div className="text-[13.5px] text-sub">{label}</div>
      <div className="num mt-1 text-[24px] font-extrabold leading-tight tracking-[-0.01em]">{value}</div>
      {sub && <div className="num mt-0.5 text-[13px] text-faint">{sub}</div>}
    </div>
  );
}

function MeTag() {
  return <span className="ml-1.5 rounded-[4px] bg-bubble px-1.5 py-[1px] align-[2px] text-[11.5px] font-bold text-ink">나</span>;
}

interface Props {
  result: LocalResult;
  ai: AiState;
  onRetry: () => void;
}

const Report = forwardRef<HTMLDivElement, Props>(function Report({ result, ai, onRetry }, ref) {
  const { stats, affection, display, settings } = result;
  const rel = getRelationship(settings.relationshipId);
  const report = ai.status === 'ok' ? ai.report : null;
  const name = (raw: string) => display[raw] ?? raw;
  const meName = settings.me ? name(settings.me) : null;
  const isMe = (shown: string) => meName !== null && shown === meName;

  const top = stats.speakers.slice(0, 10);
  const rest = stats.speakers.length - top.length;
  const statsByShown = new Map(stats.speakers.map((s) => [name(s.name), s]));

  const aiNotice =
    ai.status === 'ok' ? null : (
      <Section>
        <Panel>
          <p className="text-[16px] font-bold">
            {ai.status === 'skipped' ? 'AI 해석 없이 통계만 보여드려요' : 'AI 해석을 불러오지 못했어요'}
          </p>
          <p className="mt-1 text-[14.5px] text-sub">{ai.status === 'loading' ? '불러오는 중이에요.' : ai.message}</p>
          {ai.status === 'error' && ai.canRetry && (
            <button
              type="button"
              onClick={onRetry}
              data-export-hide
              className="mt-4 rounded-[10px] bg-ink px-4 py-2.5 text-[15px] font-bold text-white"
            >
              다시 시도
            </button>
          )}
        </Panel>
      </Section>
    );

  return (
    <div
      ref={ref}
      className="mx-auto w-full max-w-[720px] bg-paper"
      style={{ ['--accent' as string]: rel.accent, ['--accent-soft' as string]: rel.accentSoft }}
    >
      {/* 1. 표지 */}
      <section data-export-block className="bg-paper px-5 pb-10 pt-10 sm:px-8 sm:pt-14">
        <p className="text-[15px] font-semibold" style={{ color: rel.accent }}>
          {rel.label} 리포트
        </p>
        <h1 className="mt-3 text-[38px] font-extrabold leading-[1.15] tracking-[-0.025em] sm:text-[48px]">
          {report?.roomTitle ?? result.roomName}
        </h1>
        {report && <p className="mt-2 text-[16px] text-sub">{result.roomName}</p>}
        <dl className="num mt-7 grid grid-cols-3 gap-2 border-y border-line py-4 text-[14px]">
          <div>
            <dt className="text-sub">기간</dt>
            <dd className="mt-0.5 font-bold">
              {fmtDate(dayKey(stats.from))}
              <br />~ {fmtDate(dayKey(stats.to))}
            </dd>
          </div>
          <div>
            <dt className="text-sub">메시지</dt>
            <dd className="mt-0.5 text-[20px] font-extrabold">{n(stats.totalMessages)}</dd>
          </div>
          <div>
            <dt className="text-sub">참여자</dt>
            <dd className="mt-0.5 text-[20px] font-extrabold">{stats.speakers.length}명</dd>
          </div>
        </dl>
        {report?.oneLiner && (
          <div className="mt-7 flex justify-end">
            <p className="bubble-right max-w-[85%] rounded-[16px] bg-bubble px-5 py-3.5 text-[17px] font-semibold leading-snug">
              {report.oneLiner}
            </p>
          </div>
        )}
      </section>

      {/* 2. 숫자로 보는 우리 */}
      <Section title="숫자로 보는 우리">
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          <Figure label="총 메시지" value={`${n(stats.totalMessages)}개`} sub={`하루 평균 ${n(Math.round(stats.totalMessages / stats.totalDays))}개`} />
          <Figure label="대화한 날" value={`${n(stats.activeDays)}일`} sub={`${n(stats.totalDays)}일 중 ${pct(stats.activeDays / stats.totalDays)}`} />
          <Figure
            label="가장 뜨거웠던 날"
            value={stats.busiestDay ? fmtDateShort(stats.busiestDay.date) : '–'}
            sub={stats.busiestDay ? `${n(stats.busiestDay.count)}개` : undefined}
          />
          <Figure label="가장 긴 침묵" value={`${n(stats.longestSilenceDays)}일`} />
          <Figure label="가장 활발한 때" value={`${WEEKDAY_NAMES[stats.peakWeekday]}요일`} sub={fmtHour(stats.peakHour)} />
          <Figure label="대화 묶음" value={`${n(stats.sessions)}번`} sub="1시간 넘게 조용하면 새 대화" />
        </div>
      </Section>

      {/* 3. 발화량 */}
      <Section title="누가 제일 많이 말했나" desc="메시지 수 기준이에요. 사진과 이모티콘도 한 개로 셌어요.">
        <Panel>
          <BarList
            items={top.map((s) => ({ label: name(s.name), value: s.messages, note: pct(s.share, 1) }))}
          />
          {rest > 0 && <p className="mt-3 text-[13.5px] text-sub">외 {rest}명</p>}
        </Panel>
        <div className="mt-3 overflow-x-auto rounded-[14px] bg-surface">
          <table className="num w-full min-w-[460px] text-[14px]">
            <thead>
              <tr className="border-b border-line text-left text-sub">
                <th className="px-4 py-3 font-medium">이름</th>
                <th className="px-2 py-3 text-right font-medium">평균 글자</th>
                <th className="px-2 py-3 text-right font-medium">먼저 말 건 횟수</th>
                <th className="px-2 py-3 text-right font-medium">답장 시간</th>
                <th className="px-4 py-3 text-right font-medium">웃음</th>
              </tr>
            </thead>
            <tbody>
              {top.map((s) => (
                <tr key={s.name} className="border-b border-line/60 last:border-0">
                  <td className="max-w-[9rem] truncate px-4 py-2.5 font-semibold">
                    {name(s.name)}
                    {isMe(name(s.name)) && <MeTag />}
                  </td>
                  <td className="px-2 py-2.5 text-right">{s.avgLength}자</td>
                  <td className="px-2 py-2.5 text-right">{n(s.initiations)}</td>
                  <td className="px-2 py-2.5 text-right">{fmtReply(s.medianReplyMin)}</td>
                  <td className="px-4 py-2.5 text-right">{n(s.laughs)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-[12.5px] text-faint">답장 시간은 다른 사람 메시지 뒤에 답하기까지 걸린 시간의 중간값이에요.</p>
      </Section>

      {/* 4. 언제 떠드나 */}
      <Section title="언제 떠드나" desc="진할수록 메시지가 많았던 시간이에요.">
        <Panel>
          <Heatmap data={stats.heatmap} />
        </Panel>
        <Panel className="mt-3">
          <h3 className="mb-2 text-[15px] font-bold">달마다 얼마나 이야기했나</h3>
          <LineTrend points={stats.byMonth} />
        </Panel>
      </Section>

      {aiNotice}

      {/* 5. 재미있는 발견 */}
      {report && report.highlights.length > 0 && (
        <Section title="재미있는 발견">
          <div className="space-y-3">
            {report.highlights.map((h, i) => (
              <div key={i} className={`flex ${i % 2 ? 'justify-end' : 'justify-start'}`}>
                <p
                  className={`max-w-[88%] rounded-[16px] px-4 py-3 text-[15.5px] leading-relaxed ${
                    i % 2 ? 'bubble-right bg-bubble' : 'bubble-left bg-surface'
                  }`}
                >
                  {h}
                </p>
              </div>
            ))}
          </div>
        </Section>
      )}

      {/* 5-1. 대화의 흐름 (기억 노트에서 뽑은 중요한 순간) */}
      {report && report.timeline.length > 0 && (
        <Section title="우리 대화의 흐름" desc="대화 전체에서 중요했던 순간을 시간순으로 골랐어요.">
          <Panel>
            <ol className="relative ml-1.5 border-l-2 border-line">
              {report.timeline.map((t, i) => (
                <li key={i} className="relative pb-5 pl-5 last:pb-0">
                  <span
                    className="absolute -left-[7px] top-[7px] size-3 rounded-full border-2 border-surface"
                    style={{ background: rel.accent }}
                  />
                  <p className="num text-[13.5px] font-bold" style={{ color: rel.accent }}>
                    {t.when}
                  </p>
                  <p className="mt-0.5 text-[15.5px] leading-relaxed">{t.what}</p>
                </li>
              ))}
            </ol>
          </Panel>
        </Section>
      )}

      {/* 6. 주제 */}
      <Section title="무슨 얘기를 하나" desc={report ? '대화 일부를 읽고 AI가 어림한 비율이에요.' : undefined}>
        {report && (
          <Panel>
            <ul className="space-y-4">
              {report.topics.map((t) => (
                <li key={t.name}>
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-[16px] font-bold">{t.name}</span>
                    <span className="num text-[15px] font-bold" style={{ color: rel.accent }}>
                      {t.percent}%
                    </span>
                  </div>
                  <span className="mt-1.5 block h-2 rounded-[2px] bg-line/60">
                    <span className="block h-full rounded-[2px] bg-accent" style={{ width: `${t.percent}%` }} />
                  </span>
                  <p className="mt-1.5 text-[14px] leading-relaxed text-sub">{t.description}</p>
                </li>
              ))}
            </ul>
          </Panel>
        )}
        <Panel className={report ? 'mt-3' : ''}>
          <h3 className="text-[15px] font-bold">자주 쓴 단어</h3>
          <ul className="mt-3 flex flex-wrap gap-1.5">
            {stats.topWords.slice(0, 20).map((w, i) => (
              <li
                key={w.key}
                className="num rounded-[6px] px-2.5 py-1 text-[14px]"
                style={{ background: i < 5 ? 'var(--accent-soft, #e3e7ea)' : 'var(--color-paper)', fontWeight: i < 5 ? 700 : 500 }}
              >
                {w.key} <span className="text-faint">{w.count}</span>
              </li>
            ))}
          </ul>
          {stats.topEmojis.length > 0 && (
            <>
              <h3 className="mt-5 text-[15px] font-bold">자주 쓴 이모지</h3>
              <p className="num mt-2 text-[22px] tracking-[0.1em]">
                {stats.topEmojis.slice(0, 8).map((e) => (
                  <span key={e.key} title={`${e.count}번`} className="mr-2">
                    {e.key}
                  </span>
                ))}
              </p>
            </>
          )}
        </Panel>
      </Section>

      {/* 7. 멤버 소개 */}
      {report && report.speakers.length > 0 && (
        <Section title="멤버 소개">
          <div className="space-y-3">
            {report.speakers.map((sp) => {
              const st = statsByShown.get(sp.alias);
              return (
                <Panel key={sp.alias}>
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <h3 className="text-[19px] font-extrabold">{sp.nickname}</h3>
                    <span className="text-[15px] text-sub">
                      {sp.alias}
                      {isMe(sp.alias) && <MeTag />}
                    </span>
                  </div>
                  <ul className="mt-2.5 flex flex-wrap gap-1.5">
                    {sp.traits.map((t) => (
                      <li key={t} className="rounded-full px-2.5 py-0.5 text-[13px] font-semibold" style={{ background: rel.accentSoft, color: rel.accent }}>
                        {t}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-3 text-[15px] leading-relaxed">{sp.description}</p>
                  {sp.signaturePhrases.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {sp.signaturePhrases.map((p) => (
                        <span key={p} className="bubble-left ml-1.5 rounded-[12px] bg-paper px-3 py-1.5 text-[14px]">
                          {p}
                        </span>
                      ))}
                    </div>
                  )}
                  {st && (
                    <dl className="num mt-4 grid grid-cols-4 gap-2 border-t border-line pt-3 text-[13px]">
                      <div>
                        <dt className="text-sub">메시지</dt>
                        <dd className="font-bold">{n(st.messages)}</dd>
                      </div>
                      <div>
                        <dt className="text-sub">먼저 말 걸기</dt>
                        <dd className="font-bold">{n(st.initiations)}</dd>
                      </div>
                      <div>
                        <dt className="text-sub">답장</dt>
                        <dd className="font-bold">{fmtReply(st.medianReplyMin)}</dd>
                      </div>
                      <div>
                        <dt className="text-sub">연속톡</dt>
                        <dd className="font-bold">{n(st.longestStreak)}개</dd>
                      </div>
                    </dl>
                  )}
                </Panel>
              );
            })}
          </div>
        </Section>
      )}

      {/* 8. 어워드 */}
      {report && report.awards.length > 0 && (
        <Section title="어워드">
          <ul className="grid gap-2.5 sm:grid-cols-2">
            {report.awards.map((a) => (
              <li key={a.title + a.alias} className="rounded-[14px] bg-surface px-5 py-4" style={{ boxShadow: `inset 0 3px 0 ${rel.accent}` }}>
                <p className="text-[14px] font-bold" style={{ color: rel.accent }}>
                  {a.title}
                </p>
                <p className="mt-1 text-[19px] font-extrabold">{a.alias}</p>
                <p className="mt-1.5 text-[14px] leading-relaxed text-sub">{a.reason}</p>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {/* 9. 관심도 지수 */}
      {affection && (
        <Section title="관심도 지수" desc="대화 패턴으로 계산한 수치이며 마음의 크기를 뜻하지 않아요.">
          <Panel>
            <div className="flex items-end justify-between">
              <div>
                <p className="text-[15px] font-semibold">{name(affection.nameA)}</p>
                <p className="num text-[44px] font-extrabold leading-none" style={{ color: rel.accent }}>
                  {affection.scoreA}
                </p>
              </div>
              <p className="pb-1 text-[15px] font-bold text-sub">
                {affection.verdict === 'balanced' ? '거의 비슷해요' : `${name(affection.verdict)} 쪽이 조금 더`}
              </p>
              <div className="text-right">
                <p className="text-[15px] font-semibold">{name(affection.nameB)}</p>
                <p className="num text-[44px] font-extrabold leading-none text-ink">{affection.scoreB}</p>
              </div>
            </div>
            <div className="mt-4 flex h-3 overflow-hidden rounded-[3px]">
              <span style={{ width: `${affection.scoreA}%`, background: rel.accent }} />
              <span className="bg-ink" style={{ width: `${affection.scoreB}%` }} />
            </div>
            <ul className="mt-6 space-y-3">
              {affection.breakdown.map((b) => (
                <li key={b.label} className="grid grid-cols-[6.5rem_1fr] items-center gap-3 text-[14px]">
                  <span className="text-sub">{b.label}</span>
                  <span className="flex h-2 overflow-hidden rounded-[2px]">
                    <span style={{ width: `${b.shareA * 100}%`, background: rel.accent }} />
                    <span className="bg-ink/80" style={{ width: `${(1 - b.shareA) * 100}%` }} />
                  </span>
                </li>
              ))}
            </ul>
            {report?.affectionComment && <p className="mt-5 text-[15px] leading-relaxed">{report.affectionComment}</p>}
          </Panel>
        </Section>
      )}

      {/* 10. 톡방 분석 */}
      {report && report.roomAnalysis.length > 0 && (
        <Section title="톡방 분석">
          <Panel className="space-y-5">
            {report.roomAnalysis.map((p) => (
              <div key={p.heading}>
                <h3 className="text-[17px] font-bold">{p.heading}</h3>
                <p className="mt-1.5 text-[15.5px] leading-[1.75]">{p.body}</p>
              </div>
            ))}
          </Panel>
        </Section>
      )}

      {/* 11. 궁금했던 것 */}
      {report?.customAnswer && settings.customRequest && (
        <Section title="궁금했던 것">
          <div className="flex justify-end">
            <p className="bubble-right max-w-[85%] rounded-[16px] bg-bubble px-4 py-3 text-[15.5px]">{settings.customRequest}</p>
          </div>
          <div className="mt-3 flex">
            <p className="bubble-left max-w-[92%] rounded-[16px] bg-surface px-4 py-3 text-[15.5px] leading-relaxed">
              {report.customAnswer}
            </p>
          </div>
        </Section>
      )}

      {/* 12. 마무리 */}
      <section data-export-block className="bg-paper px-5 pb-14 pt-8 sm:px-8">
        {report?.closingLine && <p className="text-[20px] font-bold leading-snug">{report.closingLine}</p>}
        <p className="mt-4 text-[13px] text-faint">
          재미로 보는 분석이에요. 톡방 리포트에서 {fmtDate(dayKey(result.createdAt))}에 만들었어요.
        </p>
      </section>
    </div>
  );
});

export default Report;
