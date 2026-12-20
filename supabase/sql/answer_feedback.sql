-- 답변 만족도 평가 저장 테이블 (2026-12-21, 2차 피드백 기획 5)
-- ⚠️ 아직 실행하지 않음 — 운영 반영 시 Supabase SQL Editor에서 실행한다.
--
-- - answer_id: conversations 의 챗봇(assistant) 행 id. 외래키는 걸지 않는다 — 대화 기록이 지워져도 평가는 남게.
-- - 질문·답변은 평가 시점에 복사해 둔다(대화가 지워져도 볼 수 있게).
-- - user_id 는 저장하지 않는다. 본인 확인은 Edge Function 이 conversations 행의 user_id 로 한다.
-- - 같은 답변을 다시 평가하면 answer_id unique 로 upsert(갱신)된다.
-- - RLS 켬 + 정책 없음 → anon/authenticated 는 읽기·쓰기 불가, Edge Function(service role)만 접근.

create table if not exists public.answer_feedback (
  id          bigint generated always as identity primary key,
  answer_id   bigint      not null unique,
  question    text,
  answer      text        not null,
  rating      text        not null check (rating in ('up', 'down')),
  reason      text        check (reason in ('wrong', 'not_wanted', 'hard')),  -- 정보가 틀림 / 원하는 답이 아님 / 이해하기 어려움
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- 최근 👎 목록 조회용 (scripts/export_feedback.js)
create index if not exists answer_feedback_rating_updated_idx
  on public.answer_feedback (rating, updated_at desc);

alter table public.answer_feedback enable row level security;

-- 2026-10-30부터 새 테이블에는 service_role 권한이 자동으로 붙지 않는다 → 명시적으로 부여한다.
-- anon/authenticated 는 권한 자체를 빼서 RLS 와 이중으로 막는다.
revoke all on table public.answer_feedback from anon, authenticated;
grant select, insert, update on table public.answer_feedback to service_role;
