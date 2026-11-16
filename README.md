# 톡방 리포트

카카오톡 대화 내보내기 파일(txt 여러 개 또는 zip)을 올리면 발화량, 시간대, 주제, 멤버 특징을 리포트와 공유 카드로 만들어 주는 웹앱입니다.
기획과 설계는 [PLAN.md](./PLAN.md)에 있습니다.

## 처음 실행하기

필요한 것: Node.js 20 이상

```bash
npm install
cp .env.local.example .env.local   # Windows PowerShell: copy .env.local.example .env.local
```

`.env.local`을 열어 값을 채웁니다.

| 이름 | 설명 |
|---|---|
| `ANTHROPIC_API_KEY` | https://console.anthropic.com 에서 만든 API 키 |
| `ANTHROPIC_MODEL` | 최종 리포트를 쓰는 모델. 비우면 `claude-sonnet-5-5` |
| `ANTHROPIC_MEMORY_MODEL` | 긴 대화를 구간별로 읽는 모델. 비우면 `claude-haiku-5-5` |
| `ACCESS_CODE` | 지인에게 알려줄 접근 코드. 로컬 개발에서는 비워도 됨, 배포에서는 필수 |

```bash
npm run dev             # http://localhost:3000
npm run build:artifact  # Claude 아티팩트용 한 장짜리 HTML → artifact-dist/index.html
npm test         # 파서·통계·가리기 단위 테스트
npm run build    # 배포 전 빌드 확인
```

실제 카톡 파일로 확인하고 싶으면 `samples/` 폴더에 넣어 두세요. 이 폴더는 git에 올라가지 않습니다.

## 분석 순서

1. 브라우저: txt·zip을 읽어 합치고(겹치는 메시지는 한 번만), 통계와 관심도 지수를 계산
2. 1단계 기억 노트: 긴 대화는 4만 자씩 최대 12구간으로 나눠 `/api/memory`가 구간마다 요약·사건·화자 특징을 정리 (동시에 2개씩)
3. 2단계 리포트: `/api/analyze`가 통계 요약 + 기억 노트 + 짧은 발췌본으로 최종 리포트 작성

## Claude 아티팩트 버전

`artifact/main.tsx`는 같은 화면 코드를 쓰되, 서버 대신 보는 사람의 Claude 계정(아티팩트의 sample 기능)으로 AI를 부르고
파일 저장은 아티팩트의 downloads 기능을 씁니다. 접근 코드는 필요 없습니다. 환경마다 다른 부분은 `lib/platform.ts`에 모았습니다.

## 배포 (Vercel)

1. GitHub에 올리고 Vercel에서 가져오기
2. Project Settings → Environment Variables에 위 세 값 입력
3. Anthropic 콘솔에서 월 사용 한도를 걸어 두기 (코드가 새도 비용이 제한되도록)

## 개인정보 처리

- 대화 파일은 브라우저 메모리에만 있고, 분석이 끝나면 원본 메시지를 버립니다. localStorage, 쿠키 등에 저장하지 않습니다.
- 서버(`app/api/analyze/route.ts`)는 요청을 저장하거나 로그로 남기지 않고, Anthropic API로 전달만 합니다.
- AI에 보내는 것은 통계 요약, 대화 구간(기억 노트용, 최대 4만 자 × 12), 짧은 발췌본이며, 이름은 P1, P2로 바꾸고 전화번호·이메일·링크·주민번호·긴 숫자는 가립니다.

## 폴더 구조

```
app/page.tsx              단계 전환 (올리기 → 설정 → 분석 중 → 리포트)
app/api/memory/route.ts   1단계: 대화 구간 → 기억 노트 (무저장)
app/api/analyze/route.ts  2단계: 최종 리포트 (무저장)
artifact/                 Claude 아티팩트 진입점과 스타일
lib/files.ts              txt·zip 읽기
lib/parser/merge.ts       여러 파일 합치기, 중복 제거
lib/memory.ts             구간 나누기, 기억 노트 프롬프트, 1단계 실행기
lib/platform.ts           웹앱과 아티팩트에서 달라지는 부분
lib/server/llm.ts         서버 공통 (접근 코드, Claude 호출)
lib/parser/               txt 파서 (형식별 정규식은 formats.ts)
lib/stats.ts              통계
lib/affection.ts          관심도 지수 (썸·연인, 2명일 때)
lib/sampler.ts, mask.ts   발췌본 만들기, 개인정보 가리기, 별칭
lib/prompt.ts             프롬프트
lib/reportSchema.ts       AI 응답 형식 (zod)
lib/export.ts             PNG·PDF 저장
components/               화면
tests/                    단위 테스트와 가짜 대화 픽스처
```

## 파서가 실제 파일을 못 읽을 때

카카오톡 버전에 따라 형식이 조금 다를 수 있습니다. 못 읽는 줄의 예시를 `tests/fixtures/`에 추가하고
`lib/parser/formats.ts`의 정규식을 고친 뒤 `npm test`로 확인하세요.

글꼴: Pretendard (SIL Open Font License 1.1)
