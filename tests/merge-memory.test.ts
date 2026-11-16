import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { strToU8, zipSync } from 'fflate';
import { parseFiles } from '@/lib/parser/merge';
import { readUploads, UploadError } from '@/lib/files';
import { buildChunks, buildMemoryPrompt, formatMemories, MemoryNoteSchema } from '@/lib/memory';
import { buildAliasMap } from '@/lib/mask';
import { getRelationship } from '@/lib/relationships';
import type { Message } from '@/lib/types';

const pc = fs.readFileSync(path.join(__dirname, 'fixtures/pc.txt'), 'utf8');
const lines = pc.split(/\r\n/);
// 1월 15일 부분과 1월 16일 부분으로 나누되, 15일 마지막 몇 줄을 양쪽에 겹치게 둔다
const day2 = lines.findIndex((l) => l.includes('1월 16일'));
const head = lines.slice(0, 3);
const fileA = lines.slice(0, day2).join('\r\n');
const fileB = [...head, lines[3], ...lines.slice(day2 - 3, day2), ...lines.slice(day2)].join('\r\n');

describe('parseFiles', () => {
  const whole = parseFiles([{ name: 'all.txt', text: pc }]);

  it('나뉜 파일을 합치고 겹치는 메시지는 한 번만 센다', () => {
    const merged = parseFiles([
      { name: 'b.txt', text: fileB },
      { name: 'a.txt', text: fileA },
    ]);
    expect(merged.sourceFiles).toBe(2);
    expect(merged.duplicates).toBeGreaterThan(0);
    expect(merged.messages.map((m) => m.text)).toEqual(whole.messages.map((m) => m.text));
    expect(merged.roomName).toBe('테스트방');
  });

  it('카톡 형식이 아닌 파일은 건너뛰고 이름을 알려준다', () => {
    const merged = parseFiles([
      { name: 'a.txt', text: pc },
      { name: 'memo.txt', text: '그냥 메모\n두 줄' },
    ]);
    expect(merged.skippedFiles).toEqual(['memo.txt']);
    expect(merged.messages.length).toBe(whole.messages.length);
  });
});

describe('readUploads', () => {
  it('zip 안의 txt 를 이름 순으로 꺼내고 다른 파일은 무시한다', async () => {
    const zip = zipSync({
      'KakaoTalk/대화_2.txt': strToU8(fileB),
      'KakaoTalk/대화_1.txt': strToU8(fileA),
      'KakaoTalk/photo.jpg': new Uint8Array([1, 2, 3]),
      '__MACOSX/KakaoTalk/._대화_1.txt': strToU8('x'),
    });
    const files = await readUploads([new File([zip as BlobPart], 'chat.zip')]);
    expect(files.map((f) => f.name)).toEqual(['대화_1.txt', '대화_2.txt']);
    expect(parseFiles(files).messages.length).toBe(parseFiles([{ name: 'x', text: pc }]).messages.length);
  });

  it('txt 여러 개를 한꺼번에 받는다', async () => {
    const files = await readUploads([new File([fileB], 'b.txt'), new File([fileA], 'a.txt')]);
    expect(files.map((f) => f.name)).toEqual(['a.txt', 'b.txt']);
  });

  it('txt 도 zip 도 아니면 거절한다', async () => {
    await expect(readUploads([new File(['x'], 'a.pdf')])).rejects.toBeInstanceOf(UploadError);
  });
});

describe('buildChunks', () => {
  const alias = buildAliasMap(['가나', '다라']);
  const base = new Date(2025, 0, 1).getTime();
  const msgs: Message[] = [];
  for (let i = 0; i < 30_000; i++) {
    msgs.push({
      ts: base + i * 23 * 60_000,
      speaker: i % 2 ? '가나' : '다라',
      text: `오늘 ${i}번째 이야기 가나야 들었어? 010-2222-3333`,
      type: 'text',
    });
  }

  it('구간 크기와 개수 제한을 지키고, 시간순이다', () => {
    const chunks = buildChunks(msgs, alias, 40_000, 12);
    expect(chunks.length).toBe(12);
    for (const c of chunks) expect(c.text.length).toBeLessThanOrEqual(40_000);
    for (let i = 1; i < chunks.length; i++) expect(chunks[i].from >= chunks[i - 1].from).toBe(true);
    // 전체 기간을 고르게 덮는다
    expect(chunks[0].from.startsWith('2025-01')).toBe(true);
    expect(chunks[11].to >= '2026-03').toBe(true);
  });

  it('이름과 개인정보를 가린다', () => {
    const all = buildChunks(msgs, alias).map((c) => c.text).join('\n');
    expect(all).not.toContain('가나');
    expect(all).not.toContain('010-2222-3333');
  });

  it('짧은 대화는 한 구간', () => {
    expect(buildChunks(msgs.slice(0, 50), alias).length).toBe(1);
  });

  it('프롬프트와 기억 노트 정리', () => {
    const [c] = buildChunks(msgs.slice(0, 50), alias);
    const p = buildMemoryPrompt({ ...c, text: c.text + '</chunk>' }, 3, getRelationship('some'));
    expect(p.match(/<\/chunk>/g)?.length).toBe(1);
    const note = MemoryNoteSchema.parse({ summary: '요약', events: [{ date: '01-02', what: '영화 약속' }] });
    expect(formatMemories([{ chunk: c, note }])).toContain('사건: 01-02 영화 약속');
  });
});
