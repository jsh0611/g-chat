// 최근 👎(아쉬워요) 평가를 질문·답변·이유와 함께 CSV로 뽑는다. 사용자 ID는 넣지 않는다(테이블에도 없음).
// 실행: npm run export:feedback            (최근 30일)
//       npm run export:feedback -- --days 7
// 출력: logs/feedback-down-YYYYMMDD.csv (질문에 개인정보가 있을 수 있어 git 제외 폴더에 저장, 엑셀용 UTF-8 BOM)
// 테이블: supabase/sql/answer_feedback.sql
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

dotenv.config({ quiet: true });

const REASON_LABELS = { wrong: '정보가 틀림', not_wanted: '원하는 답이 아님', hard: '이해하기 어려움' };

const daysArg = process.argv.indexOf('--days');
const days = daysArg > -1 ? Number(process.argv[daysArg + 1]) : 30;
if (!Number.isFinite(days) || days <= 0) {
  console.error('--days 는 양수여야 합니다.');
  process.exit(1);
}

// CSV 한 칸: 쉼표·따옴표·줄바꿈이 있으면 따옴표로 감싸고 안의 따옴표는 두 번 쓴다.
// 엑셀이 수식으로 읽지 않게 =,+,-,@ 로 시작하는 값은 앞에 ' 를 붙인다.
export function csvCell(value) {
  let s = value == null ? '' : String(value);
  if (/^[=+\-@]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(rows) {
  const header = ['평가 시각', '이유', '질문', '답변'];
  const lines = rows.map((r) => [
    new Date(r.updated_at).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' }),
    REASON_LABELS[r.reason] ?? '(이유 미선택)',
    r.question ?? '',
    r.answer ?? '',
  ].map(csvCell).join(','));
  return '﻿' + [header.join(','), ...lines].join('\r\n') + '\r\n';
}

async function main() {
  const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
  const since = new Date(Date.now() - days * 86400000).toISOString();
  const { data, error } = await supabase
    .from('answer_feedback')
    .select('updated_at, reason, question, answer') // 사용자 ID 없음
    .eq('rating', 'down')
    .gte('updated_at', since)
    .order('updated_at', { ascending: false });
  if (error) {
    console.error('조회 실패:', error.message);
    process.exit(1);
  }
  const ymd = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const out = path.join('logs', `feedback-down-${ymd}.csv`);
  fs.mkdirSync('logs', { recursive: true });
  fs.writeFileSync(out, toCsv(data));
  console.log(`최근 ${days}일 👎 ${data.length}건 → ${out}`);
}

// 테스트에서 import 할 때는 실행하지 않는다
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => { console.error(e); process.exit(1); });
}
