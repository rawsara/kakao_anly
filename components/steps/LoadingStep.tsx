export default function LoadingStep({ stage }: { stage: string }) {
  return (
    <div className="mx-auto flex min-h-[70dvh] max-w-[640px] flex-col justify-center px-5" aria-live="polite">
      <div className="bubble-left inline-flex w-fit items-center gap-1.5 rounded-[16px] bg-surface px-5 py-4">
        {[0, 1, 2].map((i) => (
          <span key={i} className="typing-dot size-2.5 rounded-full bg-ink" style={{ animationDelay: `${i * 0.18}s` }} />
        ))}
      </div>
      <p className="mt-5 text-[22px] font-bold">{stage}</p>
      <p className="mt-1.5 text-[15px] text-sub">대화 길이에 따라 10초에서 몇 분까지 걸려요. 이 탭을 닫으면 처음부터 다시 해야 해요.</p>
    </div>
  );
}
