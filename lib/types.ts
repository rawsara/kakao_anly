export type MessageType =
  | 'text'
  | 'photo'
  | 'video'
  | 'emoticon'
  | 'file'
  | 'voice'
  | 'link'
  | 'deleted'
  | 'system';

export interface Message {
  /** epoch ms. 날짜·시간은 로컬 시간으로 해석한다. */
  ts: number;
  /** system 메시지는 '' */
  speaker: string;
  /** 여러 줄이면 \n으로 이어 붙임 */
  text: string;
  type: MessageType;
}

export type ChatFormat = 'pc' | 'android' | 'ios';

export interface ParsedChat {
  roomName: string;
  format: ChatFormat;
  /** 시간순 */
  messages: Message[];
  /** 메시지 많은 순 (system 제외) */
  participants: string[];
  totalLines: number;
  /** 어떤 패턴에도 안 맞고 이어 붙일 앞 메시지도 없던 줄 수 */
  failedLines: number;
  /** 여러 파일을 합쳤을 때만: 합친 txt 수, 건너뛴 파일, 겹쳐서 뺀 메시지 수 */
  sourceFiles?: number;
  skippedFiles?: string[];
  duplicates?: number;
}

export interface AnalysisSettings {
  relationshipId: string;
  me: string | null;
  from: number;
  to: number;
  customRequest: string;
  anonymize: boolean;
}

export interface CountItem {
  key: string;
  count: number;
}

export interface SpeakerStats {
  name: string;
  messages: number;
  share: number;
  chars: number;
  avgLength: number;
  initiations: number;
  /** 답장 시간 중앙값(분). 답장 기록이 없으면 null */
  medianReplyMin: number | null;
  questions: number;
  laughs: number;
  cries: number;
  photos: number;
  emoticons: number;
  links: number;
  lateNight: number;
  longestStreak: number;
  lastWordCount: number;
  topWords: CountItem[];
  affectionWords: number;
}

export interface ChatStats {
  from: number;
  to: number;
  totalMessages: number;
  activeDays: number;
  totalDays: number;
  byMonth: { month: string; count: number }[];
  /** [요일 0=일 ~ 6=토][시 0~23] */
  heatmap: number[][];
  peakHour: number;
  peakWeekday: number;
  busiestDay: { date: string; count: number } | null;
  longestSilenceDays: number;
  sessions: number;
  topWords: CountItem[];
  topEmojis: CountItem[];
  /** 메시지 많은 순 */
  speakers: SpeakerStats[];
}

export interface AffectionResult {
  nameA: string;
  nameB: string;
  scoreA: number;
  scoreB: number;
  breakdown: { label: string; shareA: number }[];
  /** 'balanced' 또는 점수가 높은 쪽 이름 */
  verdict: string;
}
