export const WEEKDAY_NAMES = ['일', '월', '화', '수', '목', '금', '토'];

export function fmtDate(key: string): string {
  const [y, m, d] = key.split('-');
  return `${y}.${m}.${d}`;
}

export function fmtDateShort(key: string): string {
  const [y, m, d] = key.split('-');
  return `${y.slice(2)}.${m}.${d}`;
}

export function fmtReply(min: number | null): string {
  if (min === null) return '–';
  if (min < 1) return '1분 안';
  if (min < 60) return `${Math.round(min)}분`;
  const h = min / 60;
  return `${h < 10 ? h.toFixed(1).replace(/\.0$/, '') : Math.round(h)}시간`;
}

export function fmtHour(h: number): string {
  if (h === 0) return '밤 12시';
  if (h < 6) return `새벽 ${h}시`;
  if (h < 12) return `오전 ${h}시`;
  if (h === 12) return '낮 12시';
  if (h < 18) return `오후 ${h - 12}시`;
  return `저녁 ${h - 12}시`;
}

export function pct(v: number, digits = 0): string {
  return `${(v * 100).toFixed(digits)}%`;
}

export const n = (v: number) => v.toLocaleString('ko-KR');
