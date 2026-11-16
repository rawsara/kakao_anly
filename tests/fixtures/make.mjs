// 가짜 대화로 형식별 픽스처를 만든다. 실행: node tests/fixtures/make.mjs
import fs from 'node:fs';
import path from 'node:path';
const dir = path.dirname(new URL(import.meta.url).pathname);
const data = JSON.parse(fs.readFileSync(path.join(dir, 'expected.json'), 'utf8'));
const ampm = (h) => (h < 12 ? '오전' : '오후');
const h12 = (h) => (h % 12 === 0 ? 12 : h % 12);
const t12 = (h, mi) => `${ampm(h)} ${h12(h)}:${String(mi).padStart(2, '0')}`;

// PC
let pc = [`﻿${data.roomName} 님과 카카오톡 대화`, '저장한 날짜 : 2026-01-17 10:00:00', ''];
for (const d of data.days) {
  pc.push(`--------------- ${d.y}년 ${d.m}월 ${d.d}일 ${d.dow} ---------------`);
  for (const it of d.items) {
    if (it.system) pc.push(it.text);
    else pc.push(`[${it.speaker}] [${t12(it.h, it.mi)}] ${it.text}`);
  }
}
fs.writeFileSync(path.join(dir, 'pc.txt'), pc.join('\r\n') + '\r\n');

// Android
let an = [`${data.roomName} 님과 카카오톡 대화`, '저장한 날짜 : 2026년 1월 17일 오전 10:00', ''];
for (const d of data.days) {
  an.push('', `${d.y}년 ${d.m}월 ${d.d}일 ${t12(0, 0)}`);
  for (const it of d.items) {
    const p = `${d.y}년 ${d.m}월 ${d.d}일 ${t12(it.h, it.mi)}, `;
    an.push(it.system ? p + it.text : `${p}${it.speaker} : ${it.text}`);
  }
}
fs.writeFileSync(path.join(dir, 'android.txt'), an.join('\n') + '\n');

// iOS (24시간제 섞기: 홀수 분은 24시간제)
let io = [`${data.roomName} 님과 카카오톡 대화`, '저장한 날짜 : 2026. 1. 17. 오전 10:00', ''];
for (const d of data.days) {
  io.push('', `${d.y}년 ${d.m}월 ${d.d}일 ${d.dow}`);
  for (const it of d.items) {
    const time = it.mi % 2 ? `${it.h}:${String(it.mi).padStart(2, '0')}` : t12(it.h, it.mi);
    const p = `${d.y}. ${d.m}. ${d.d}. ${time}, `;
    io.push(it.system ? p + it.text : `${p}${it.speaker} : ${it.text}`);
  }
}
fs.writeFileSync(path.join(dir, 'ios.txt'), io.join('\n') + '\n');
console.log('ok');
