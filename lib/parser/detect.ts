import type { ChatFormat } from '../types';
import { MOBILE_LINE, MOBILE_SPEAKER, PC_MESSAGE, mobileFormatOf } from './formats';

export const MIN_MATCHED_LINES = 5;

/** 앞 300줄을 보고 형식을 고른다. 판별이 안 되면 null. */
export function detectFormat(lines: string[]): ChatFormat | null {
  let pc = 0;
  let android = 0;
  let ios = 0;
  for (const line of lines.slice(0, 300)) {
    if (PC_MESSAGE.test(line)) {
      pc++;
      continue;
    }
    const m = MOBILE_LINE.exec(line);
    if (m && m[7] && MOBILE_SPEAKER.test(m[7])) {
      if (mobileFormatOf(line) === 'android') android++;
      else ios++;
    }
  }
  const best = Math.max(pc, android, ios);
  if (best < MIN_MATCHED_LINES) return null;
  if (best === pc) return 'pc';
  return best === android ? 'android' : 'ios';
}
