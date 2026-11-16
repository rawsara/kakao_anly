import type { ChatFormat, MessageType } from '../types';

/**
 * 카카오톡 txt 내보내기 형식별 정규식.
 * 실제 파일과 다르면 여기만 고치면 된다. (tests/fixtures 에 사례를 추가할 것)
 */

/** PC: "--------------- 2026년 1월 15일 목요일 ---------------" */
export const PC_DATE = /^-{3,}\s*(\d{4})년 (\d{1,2})월 (\d{1,2})일.*?-{3,}\s*$/;

/** PC: "[엄마] [오후 3:12] 저녁 뭐 먹을래" */
export const PC_MESSAGE = /^\[(.+?)\] \[(?:(오전|오후) )?(\d{1,2}):(\d{2})\] ?(.*)$/;

/**
 * 모바일(안드로이드·아이폰): 날짜와 시간으로 시작하는 줄.
 *  - 안드로이드: "2026년 1월 15일 오후 3:12, 엄마 : 저녁 뭐 먹을래"
 *  - 아이폰:     "2026. 1. 15. 오후 3:12, 엄마 : 저녁 뭐 먹을래"  (24시간제도 허용)
 * 그룹: 1 년, 2 월, 3 일, 4 오전/오후, 5 시, 6 분, 7 나머지(없을 수 있음)
 */
export const MOBILE_LINE =
  /^(\d{4})(?:년 |\. ?)(\d{1,2})(?:월 |\. ?)(\d{1,2})(?:일|\.),? (?:(오전|오후) ?)?(\d{1,2}):(\d{2})(?:,\s?(.*))?$/;

/** 모바일 날짜 구분선: "2026년 1월 15일 목요일", "2026. 1. 15. 목요일" */
export const MOBILE_DATE_ONLY = /^(\d{4})(?:년 |\. ?)(\d{1,2})(?:월 |\. ?)(\d{1,2})(?:일|\.)\s*\S요일\s*$/;

/** 모바일 메시지 나머지 부분: "엄마 : 저녁 뭐 먹을래" */
export const MOBILE_SPEAKER = /^(.+?) :(?: (.*))?$/;

/** 머리말 (첫 몇 줄) */
export const HEADER_LINE = /(카카오톡 대화|저장한 날짜)/;
export const ROOM_NAME = /^(.+?)\s*(?:님과)?\s*카카오톡 대화\s*$/;

/** 화자가 없는 시스템 문장 */
export const SYSTEM_PHRASE =
  /(님이 들어왔습니다|님이 나갔습니다|님을 초대했습니다|님을 초대하였습니다|님을 내보냈습니다|채팅방 관리자가|방장이|운영정책을 위반한)/;

export function isSystemSentence(line: string): boolean {
  return SYSTEM_PHRASE.test(line) && line.length < 200;
}

/** 오전/오후 → 24시간 */
export function to24(ampm: string | undefined, hour: number): number {
  if (ampm === '오전') return hour === 12 ? 0 : hour;
  if (ampm === '오후') return hour === 12 ? 12 : hour + 12;
  return hour;
}

export function classify(text: string): MessageType {
  const t = text.trim();
  if (/^사진( \d+장)?$/.test(t)) return 'photo';
  if (t === '동영상') return 'video';
  if (t === '이모티콘') return 'emoticon';
  if (t === '음성메시지' || t === '음성 메시지') return 'voice';
  if (/^파일: /.test(t)) return 'file';
  if (t === '삭제된 메시지입니다.') return 'deleted';
  if (/^https?:\/\/\S+$/.test(t)) return 'link';
  return 'text';
}

export function mobileFormatOf(line: string): ChatFormat {
  return /^\d{4}년/.test(line) ? 'android' : 'ios';
}
