const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
/** 월요일부터 보여준다 */
const ROW_ORDER = [1, 2, 3, 4, 5, 6, 0];

export interface BarItem {
  label: string;
  value: number;
  /** 오른쪽에 쓰는 글자. 없으면 value */
  note?: string;
  highlight?: boolean;
}

export function BarList({ items, size = 'md' }: { items: BarItem[]; size?: 'md' | 'lg' }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  const big = size === 'lg';
  return (
    <ul className={big ? 'space-y-7' : 'space-y-3'}>
      {items.map((it) => (
        <li key={it.label} className="grid items-center gap-x-3" style={{ gridTemplateColumns: big ? '260px 1fr 150px' : '6.5rem 1fr 4.5rem' }}>
          <span className={`truncate ${big ? 'text-[38px] font-semibold' : 'text-sm font-medium'}`}>{it.label}</span>
          <span className={`block rounded-[3px] bg-line/60 ${big ? 'h-9' : 'h-3'}`}>
            <span
              className="block h-full rounded-[3px]"
              style={{
                width: `${Math.max(2, (it.value / max) * 100)}%`,
                background: it.highlight === false ? 'var(--color-faint)' : 'var(--accent, #4a5a66)',
              }}
            />
          </span>
          <span className={`num text-right ${big ? 'text-[38px] font-bold' : 'text-sm text-sub'}`}>{it.note ?? it.value}</span>
        </li>
      ))}
    </ul>
  );
}

export function Heatmap({ data, compact = false }: { data: number[][]; compact?: boolean }) {
  const max = Math.max(1, ...data.flat());
  return (
    <div role="img" aria-label="요일과 시간대별 메시지 수" className="w-full">
      <div className="grid gap-[3px]" style={{ gridTemplateColumns: `${compact ? '56px' : '1.5rem'} repeat(24, minmax(0, 1fr))` }}>
        {ROW_ORDER.map((wd) => (
          <div key={wd} className="contents">
            <span className={`self-center text-sub ${compact ? 'text-[30px]' : 'text-xs'}`}>{WEEKDAYS[wd]}</span>
            {data[wd].map((v, h) => (
              <span
                key={h}
                title={`${WEEKDAYS[wd]}요일 ${h}시 · ${v}개`}
                className="aspect-square rounded-[2px]"
                style={{
                  background: v === 0 ? 'var(--color-line)' : 'var(--accent, #4a5a66)',
                  opacity: v === 0 ? 0.45 : 0.18 + 0.82 * (v / max),
                }}
              />
            ))}
          </div>
        ))}
        <span />
        {Array.from({ length: 24 }, (_, h) => (
          <span key={h} className={`text-center text-faint ${compact ? 'text-[24px]' : 'text-[10px]'}`}>
            {h % 6 === 0 ? h : ''}
          </span>
        ))}
      </div>
    </div>
  );
}

export function LineTrend({ points }: { points: { month: string; count: number }[] }) {
  if (points.length < 2) {
    return <p className="text-sm text-sub">한 달 안의 대화라 월별 흐름은 그리지 않았어요.</p>;
  }
  const W = 640;
  const H = 180;
  const P = { l: 8, r: 8, t: 20, b: 28 };
  const max = Math.max(1, ...points.map((p) => p.count));
  const x = (i: number) => P.l + (i / (points.length - 1)) * (W - P.l - P.r);
  const y = (v: number) => P.t + (1 - v / max) * (H - P.t - P.b);
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.count).toFixed(1)}`).join(' ');
  const peak = points.reduce((b, p, i) => (p.count > points[b].count ? i : b), 0);
  const label = (m: string) => m.replace(/^(\d{4})-(\d{2})$/, (_, yy, mm) => `${yy.slice(2)}.${mm}`);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="월별 메시지 수 추이">
      {[0.5, 1].map((f) => (
        <line key={f} x1={P.l} x2={W - P.r} y1={y(max * f)} y2={y(max * f)} stroke="var(--color-line)" strokeWidth="1" />
      ))}
      <line x1={P.l} x2={W - P.r} y1={y(0)} y2={y(0)} stroke="var(--color-faint)" strokeWidth="1" />
      <path d={`${d} L${x(points.length - 1)},${y(0)} L${x(0)},${y(0)} Z`} fill="var(--accent, #4a5a66)" opacity="0.1" />
      <path d={d} fill="none" stroke="var(--accent, #4a5a66)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(peak)} cy={y(points[peak].count)} r="4.5" fill="var(--accent, #4a5a66)" />
      <text
        x={Math.min(Math.max(x(peak), 40), W - 40)}
        y={y(points[peak].count) - 9}
        textAnchor="middle"
        fontSize="13"
        fontWeight="700"
        fill="var(--color-ink)"
      >
        {label(points[peak].month)} · {points[peak].count.toLocaleString()}개
      </text>
      <text x={P.l} y={H - 8} fontSize="12" fill="var(--color-sub)">
        {label(points[0].month)}
      </text>
      <text x={W - P.r} y={H - 8} fontSize="12" fill="var(--color-sub)" textAnchor="end">
        {label(points[points.length - 1].month)}
      </text>
    </svg>
  );
}

export { WEEKDAYS };
