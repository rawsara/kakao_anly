import { strFromU8, unzipSync } from 'fflate';
import type { TextFile } from './parser/merge';

export const MAX_UPLOAD_BYTES = 100 * 1024 * 1024;

export class UploadError extends Error {}

function isJunk(name: string) {
  const base = name.split('/').pop() ?? name;
  return name.startsWith('__MACOSX/') || base.startsWith('._') || base.startsWith('.');
}

function decode(bytes: Uint8Array): string {
  // 카카오톡 내보내기는 UTF-8. 혹시 UTF-8 이 아니면 EUC-KR 로 다시 읽어 본다.
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    try {
      return new TextDecoder('euc-kr').decode(bytes);
    } catch {
      return strFromU8(bytes);
    }
  }
}

/** 고른 파일(txt 여러 개 또는 zip)에서 txt 들을 꺼낸다 */
export async function readUploads(list: FileList | File[]): Promise<TextFile[]> {
  const files = [...list];
  const total = files.reduce((s, f) => s + f.size, 0);
  if (total > MAX_UPLOAD_BYTES) throw new UploadError('100MB보다 큰 파일은 분석할 수 없어요. 기간을 나눠 내보내 주세요.');

  const out: TextFile[] = [];
  for (const f of files) {
    if (/\.zip$/i.test(f.name)) {
      let entries: Record<string, Uint8Array>;
      try {
        entries = unzipSync(new Uint8Array(await f.arrayBuffer()), {
          filter: (info) => /\.txt$/i.test(info.name) && !isJunk(info.name),
        });
      } catch {
        throw new UploadError('zip 파일을 열지 못했어요. 암호가 걸려 있거나 손상된 파일일 수 있어요.');
      }
      for (const [name, bytes] of Object.entries(entries)) out.push({ name: name.split('/').pop() ?? name, text: decode(bytes) });
    } else if (/\.txt$/i.test(f.name)) {
      out.push({ name: f.name, text: decode(new Uint8Array(await f.arrayBuffer())) });
    }
  }
  if (out.length === 0) {
    throw new UploadError('txt 파일이나 txt가 든 zip 파일을 골라 주세요. 카카오톡에서 "텍스트만 보내기"로 내보낸 파일이면 돼요.');
  }
  // 이름 순 (대화_1.txt, 대화_2.txt …)
  out.sort((a, b) => a.name.localeCompare(b.name, 'ko', { numeric: true }));
  return out;
}
