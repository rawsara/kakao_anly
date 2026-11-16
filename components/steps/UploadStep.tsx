'use client';

import { useRef, useState } from 'react';
import { UnsupportedFormatError } from '@/lib/parser';
import { parseFiles } from '@/lib/parser/merge';
import { readUploads, UploadError } from '@/lib/files';
import type { ParsedChat } from '@/lib/types';
import { platform } from '@/lib/platform';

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

  async function handleFiles(list: FileList | null | undefined) {
    if (!list || list.length === 0) return;
    setError(null);
    setBusy(true);
    try {
      const texts = await readUploads(list);
      const chat = parseFiles(texts);
      if (chat.messages.length === 0) throw new UnsupportedFormatError();
      onParsed(chat);
    } catch (e) {
      setError(
        e instanceof UploadError
          ? e.message
          : e instanceof UnsupportedFormatError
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
          handleFiles(e.dataTransfer.files);
        }}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-[16px] border-2 border-dashed px-6 py-12 text-center transition-colors ${
          dragging ? 'border-ink bg-surface' : 'border-line bg-surface/70 hover:border-faint'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".txt,.zip,text/plain,application/zip"
          multiple
          className="sr-only"
          onChange={(e) => handleFiles(e.target.files)}
        />
        <span className="text-[19px] font-bold">{busy ? '읽는 중…' : '대화 파일 올리기'}</span>
        <span className="mt-1.5 text-sm text-sub">txt 또는 zip 파일을 끌어다 놓거나 눌러서 고르세요</span>
        <span className="mt-1 text-[13px] text-faint">대화가 길어 txt가 여러 개면 한꺼번에 고르거나 zip으로 묶어 올려도 돼요</span>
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
          <li>{platform.aiPrivacyLine}</li>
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
