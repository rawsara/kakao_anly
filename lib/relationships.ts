export interface Relationship {
  id: string;
  label: string;
  /** 설정 화면 설명 */
  hint: string;
  /** 권장 인원. 2 = 1:1 전용, 3 = 3명 이상 */
  people: 'one-on-one' | 'group' | 'any';
  toneInstruction: string;
  includeSections: string[];
  excludeNote: string;
  showAffection: boolean;
  /** 리포트 강조색 */
  accent: string;
  accentSoft: string;
}

export const RELATIONSHIPS: Relationship[] = [
  {
    id: 'friends_group',
    label: '친구 단톡방',
    hint: '3명 이상 친구들',
    people: 'group',
    toneInstruction: '친한 친구가 놀리듯 장난스럽게 쓰되, 선을 넘지 않는다.',
    includeSections: ['어워드', '역할 별명', '단골 주제', '유행어'],
    excludeNote: '호감도나 누가 누구를 더 좋아하는지는 다루지 않는다.',
    showAffection: false,
    accent: '#B8860B',
    accentSoft: '#F6EBCF',
  },
  {
    id: 'friend_1on1',
    label: '친구 1:1',
    hint: '둘이 하는 친구 대화',
    people: 'one-on-one',
    toneInstruction: '편하고 장난스럽게 쓴다.',
    includeSections: ['대화 균형', '케미 포인트', '단골 주제'],
    excludeNote: '호감도나 연애 감정은 다루지 않는다.',
    showAffection: false,
    accent: '#B8860B',
    accentSoft: '#F6EBCF',
  },
  {
    id: 'work_group',
    label: '회사 단톡방',
    hint: '팀, 동료, 프로젝트방',
    people: 'any',
    toneInstruction: '정중하고 건조한 유머로 쓴다. 회사 보고서처럼 담백하게.',
    includeSections: ['응답 속도', '업무 시간 외 대화 비율', '소통 스타일'],
    excludeNote: '호감도를 다루지 않고, 개인의 업무 능력이나 인성을 평가하는 표현을 쓰지 않는다.',
    showAffection: false,
    accent: '#2F4A7A',
    accentSoft: '#DFE6F2',
  },
  {
    id: 'family_group',
    label: '가족 단톡방',
    hint: '가족, 친척',
    people: 'any',
    toneInstruction: '따뜻하고 다정하게 쓴다.',
    includeSections: ['안부 빈도', '누가 대화를 여는지', '가족만의 표현'],
    excludeNote: '호감도를 다루지 않고, 가족 구성원을 놀리지 않는다.',
    showAffection: false,
    accent: '#5F7A3A',
    accentSoft: '#E5ECD9',
  },
  {
    id: 'some',
    label: '썸',
    hint: '알아가는 중인 사이',
    people: 'one-on-one',
    toneInstruction: '설레는 분위기로 쓰되 단정하지 않는다.',
    includeSections: ['관심도 지수', '시그널 모음', '시기별 온도 변화'],
    excludeNote: '"사귄다", "안 된다" 같은 단정적인 결론을 내리지 않는다.',
    showAffection: true,
    accent: '#B83E6A',
    accentSoft: '#F6DDE6',
  },
  {
    id: 'couple',
    label: '연인',
    hint: '연애 중인 1:1',
    people: 'one-on-one',
    toneInstruction: '다정하게 쓴다.',
    includeSections: ['관심도 지수', '애정 표현 스타일', '대화 습관', '시기별 변화'],
    excludeNote: '이별이나 불화를 예측하지 않는다.',
    showAffection: true,
    accent: '#B83E6A',
    accentSoft: '#F6DDE6',
  },
  {
    id: 'other',
    label: '기타',
    hint: '동호회, 스터디 등',
    people: 'any',
    toneInstruction: '중립적이고 친절하게 쓴다.',
    includeSections: ['공통 항목'],
    excludeNote: '호감도를 다루지 않는다.',
    showAffection: false,
    accent: '#4A5A66',
    accentSoft: '#E3E7EA',
  },
];

export function getRelationship(id: string): Relationship {
  return RELATIONSHIPS.find((r) => r.id === id) ?? RELATIONSHIPS[RELATIONSHIPS.length - 1];
}

/** 인원 조건이 안 맞으면 안내 문구 */
export function sizeWarning(r: Relationship, speakerCount: number): string | null {
  if (r.people === 'one-on-one' && speakerCount !== 2) return '이 유형은 2명 대화에 맞춰져 있어요. 관심도 지수는 계산하지 않아요.';
  if (r.people === 'group' && speakerCount < 3) return '이 유형은 3명 이상 단톡방에 맞춰져 있어요.';
  return null;
}
