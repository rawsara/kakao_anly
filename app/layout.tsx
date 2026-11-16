import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import './globals.css';

const pretendard = localFont({
  src: './fonts/PretendardVariable.woff2',
  variable: '--font-pretendard',
  weight: '45 920',
  display: 'swap',
});

export const metadata: Metadata = {
  title: '톡방 리포트',
  description: '카카오톡 대화를 올리면 발화량, 주제, 멤버 특징을 리포트로 정리해 드려요.',
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: '#eef1f4',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko" className={pretendard.variable}>
      <body className="min-h-dvh antialiased">{children}</body>
    </html>
  );
}
