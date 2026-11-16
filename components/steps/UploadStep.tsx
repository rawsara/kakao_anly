'use client';

import { useRef, useState } from 'react';
import { parseChat, UnsupportedFormatError } from '@/lib/parser';
import type { ParsedChat } from '@/lib/types';

const MAX_BYTES = 20 * 1024 * 1024;

const GUIDES = [
  {
    device: 'PC',
    steps: '채팅방 오른쪽 위 메뉴(≡) → 대화 내용 → 대화 내보내기 → 텍스트 파일로 저장',
  },
  {
    device: '안드로이드',
    steps: '채팅방 메뉴(≡) → 아래쪽 톱니바퀴 → 대화 내용 내보내기 → 텍스트만 보내기 → 내 휴대폰에 저장',
  },
  {
    device: '아이폰',
    steps: '채팅방 메뉴(≡) → 아래쪽 톱니바퀴 → 대화 내용 내보내기 → 텍스트만 보내기 → 파일에 저장',
  },
];

export default function UploadStep({ onParsed }: { onParsed: (chat: ParsedChat) => void }) {
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setError(null);
    if (!/\.txt$/i.test(file.name)) {
      setError('txt 파일만 올릴 수 있어요. 카카오톡에서 "텍스트만 보내기"로 내보낸 파일을 골라 주세요.');
      return;
    }
    if (file.size > MAX_BYTES) {
      setError('20MB보다 큰 파일은 분석할 수 없어요. 기간을 나눠 내보내 주세요.');
      return;
    }
    setBusy(true);
    try {
      const text = await file.text();
      const chat = parseChat(text, file.name);
      if (chat.messages.length === 0) throw new UnsupportedFormatError();
      onParsed(chat);
    } catch (e) {
      setError(
        e instanceof UnsupportedFormatError
          ? '카카오톡 대화 내보내기 파일이 맞는지 확인해 주세요. 아래 내보내는 방법을 참고하면 돼요.'
          : '파일을 읽지 못했어요. 다른 파일로 다시 시도해 주세요.',
      );
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  return (
    <div className="mx-auto max-w-[640px] px-5 pb-20 pt-14 sm:pt-20">
      <header className="mb-10">
        <div className="bubble-left mb-3 inline-block rounded-[14px] bg-surface px-4 py-2.5 text-[15px] text-sub shadow-[0_1px_0_var(--color-line)]">
          우리 톡방, 어떤 사이로 보일까?
        </div>
        <h1 className="text-[40px] font-extrabold leading-[1.15] tracking-[-0.02em] sm:text-[52px]">톡방 리포트</h1>
        <p className="mt-3 max-w-[30em] text-[17px] leading-relaxed text-sub">
          카카오톡 대화 파일을 올리면 누가 얼마나 말했는지, 무슨 얘기를 하는지, 멤버마다 어떤 말투인지 정리해 드려요.
        </p>
      </header>

      <label
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          handleFile(e.dataTransfer.files[0]);
        }}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-[16px] border-2 border-dashed px-6 py-12 text-center transition-colors ${
          dragging ? 'border-ink bg-surface' : 'border-line bg-surface/70 hover:border-faint'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".txt,text/plain"
          className="sr-only"
          onChange={(e) => handleFile(e.target.files?.[0])}
        />
        <span className="text-[19px] font-bold">{busy ? '읽는 중…' : '대화 파일 올리기'}</span>
        <span className="mt-1.5 text-sm text-sub">txt 파일을 끌어다 놓거나 눌러서 고르세요</span>
      </label>

      {error && (
        <p role="alert" className="mt-4 rounded-[10px] bg-[#fdecea] px-4 py-3 text-[15px] text-danger">
          {error}
        </p>
      )}

      <section className="mt-10 rounded-[14px] bg-surface px-5 py-5">
        <h2 className="text-[15px] font-bold">대화는 이렇게 다뤄요</h2>
        <ul className="mt-3 space-y-2 text-[14.5px] leading-relaxed text-sub">
          <li>올린 파일은 이 브라우저 탭의 메모리에만 있고, 탭을 닫거나 새로고침하면 사라져요.</li>
          <li>서버와 데이터베이스에 대화를 저장하지 않고, 기록도 남기지 않아요.</li>
          <li>AI 해석을 위해 대화 일부를 이름과 전화번호 같은 정보를 가린 뒤 AI에 한 번 보내요.</li>
          <li>결과는 재미로 보는 분석이에요. 사람의 마음이나 관계를 판정하지 않아요.</li>
        </ul>
      </section>

      <details className="group mt-3 rounded-[14px] bg-surface px-5 py-4">
        <summary className="cursor-pointer list-none text-[15px] font-bold">
          <span className="inline-block w-4 transition-transform group-open:rotate-90">›</span>
          대화 파일 내보내는 방법
        </summary>
        <dl className="mt-3 space-y-3 text-[14.5px] leading-relaxed">
          {GUIDES.map((g) => (
            <div key={g.device} className="grid grid-cols-[5.5rem_1fr] gap-2">
              <dt className="font-semibold">{g.device}</dt>
              <dd className="text-sub">{g.steps}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-[13px] text-faint">메뉴 이름은 카카오톡 버전에 따라 조금 다를 수 있어요.</p>
      </details>
    </div>
  );
}
