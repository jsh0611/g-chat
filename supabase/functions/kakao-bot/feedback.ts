// 답변 만족도 평가 (2026-12-21, 2차 피드백 기획 5)
// - 본 답변에만 quickReplies "👍 도움됐어요 / 👎 아쉬워요"를 붙인다(블록 ID는 FEEDBACK_BLOCK_ID, 없으면 안 붙임).
// - 평가 클릭은 오픈빌더 평가 블록 → 같은 스킬로 오고 action.clientExtra 에 { fb, aid, v | r } 가 담긴다.
//   index.ts 가 LLM·백그라운드 처리 전에 handleFeedbackRequest 로 넘겨 바로(useCallback 없이) 응답한다.
// - 이 파일은 LLM 클라이언트를 쓰지 않는다 — 평가 클릭은 LLM 호출 0회.
// - 평가 클릭은 conversations 에 저장하지 않는다(클릭 뒤 "응"이 직전 답변의 제안을 이어가도록).

export const RATING_UP_LABEL = '👍 도움됐어요';
export const RATING_DOWN_LABEL = '👎 아쉬워요';
export const REASONS = {
  wrong: '정보가 틀림',
  not_wanted: '원하는 답이 아님',
  hard: '이해하기 어려움',
} as const;
export type ReasonCode = keyof typeof REASONS;

export const SAVE_TIMEOUT_MS = 3000; // 카카오 5초 제한 안쪽 — 넘기면 안내부터 보내고 저장은 waitUntil 로 이어간다

const MSG_UP = '의견 감사합니다! 더 궁금한 점이 있으면 편하게 물어봐 주세요.';
const MSG_ASK_REASON = '아쉬운 점을 알려주셔서 감사합니다. 어떤 점이 아쉬우셨나요?';
const MSG_DOWN_DONE = '의견 감사합니다. 말씀해 주신 내용을 반영해 더 정확하게 안내하도록 하겠습니다.';

// ─── 평가 버튼을 붙일 답변인지 ───
// 되묻는 답변(시설 목록을 보여주고 고르게 하는 답변)에는 붙이지 않는다. 코드 규칙만 쓴다:
// 번호 목록이 3줄 이상이고, 첫 번호 항목보다 앞의 글이나 마지막 줄에 "어떤/어느/몇 번 … ?" 질문이 있으면 되묻기.
// (실제 망상 요금 되묻기는 질문이 첫 줄, 마지막 줄은 "알려주시면 안내해 드릴게요")
const NUMBERED_LINE = /^\s*\d+[.)]\s+\S/;
const WHICH_QUESTION = /(어떤|어느|몇 ?번)[^\n?？]*[?？]/;
export function isClarifyAnswer(text: string): boolean {
  const lines = text.split('\n');
  const numbered = lines.map((l, i) => (NUMBERED_LINE.test(l) ? i : -1)).filter((i) => i >= 0);
  if (numbered.length < 3) return false;
  const before = lines.slice(0, numbered[0]).join('\n');
  const content = lines.filter((l) => l.trim() && !/https?:\/\//.test(l));
  const last = content.at(-1) ?? '';
  return WHICH_QUESTION.test(before) || WHICH_QUESTION.test(last);
}

export type QuickReply = { label: string; action: 'block'; blockId: string; extra: Record<string, unknown> };

// 본 답변에 붙일 평가 버튼 — 블록 ID나 답변 id가 없거나 되묻는 답변이면 undefined(버튼 없음)
export function ratingQuickReplies(answer: string, answerId: number | null | undefined, blockId: string | undefined): QuickReply[] | undefined {
  if (!blockId || !answerId || isClarifyAnswer(answer)) return undefined;
  return [
    { label: RATING_UP_LABEL, action: 'block', blockId, extra: { fb: 1, aid: answerId, v: 'up' } },
    { label: RATING_DOWN_LABEL, action: 'block', blockId, extra: { fb: 1, aid: answerId, v: 'down' } },
  ];
}

function reasonQuickReplies(answerId: number, blockId: string): QuickReply[] {
  return (Object.keys(REASONS) as ReasonCode[]).map((r) => ({
    label: REASONS[r], action: 'block', blockId, extra: { fb: 1, aid: answerId, r },
  }));
}

// ─── 저장소 ───
export type AnswerRow = { id: number; user_id: string; role: string; content: string };
export type FeedbackRow = {
  answer_id: number;
  question: string | null;
  answer: string;
  rating: 'up' | 'down';
  reason: ReasonCode | null;
  updated_at: string;
};
export interface FeedbackStore {
  getAnswer(answerId: number): Promise<AnswerRow | null>;
  // 같은 사용자의 사용자 행 중 답변 id보다 작은 가장 최근 행(= 그 답변의 질문)
  getQuestion(userId: string, answerId: number): Promise<string | null>;
  getFeedback(answerId: number): Promise<{ rating: string; reason: string | null } | null>;
  upsertFeedback(row: FeedbackRow): Promise<void>;
}

// deno-lint-ignore no-explicit-any
export function supabaseFeedbackStore(supabase: any): FeedbackStore {
  return {
    async getAnswer(answerId) {
      const { data, error } = await supabase.from('conversations')
        .select('id, user_id, role, content').eq('id', answerId).maybeSingle();
      if (error) throw new Error(`답변 조회 실패: ${error.message}`);
      return data ?? null;
    },
    async getQuestion(userId, answerId) {
      const { data, error } = await supabase.from('conversations')
        .select('content').eq('user_id', userId).eq('role', 'user').lt('id', answerId)
        .order('id', { ascending: false }).limit(1);
      if (error) throw new Error(`질문 조회 실패: ${error.message}`);
      return data?.[0]?.content ?? null;
    },
    async getFeedback(answerId) {
      const { data, error } = await supabase.from('answer_feedback')
        .select('rating, reason').eq('answer_id', answerId).maybeSingle();
      if (error) throw new Error(`평가 조회 실패: ${error.message}`);
      return data ?? null;
    },
    async upsertFeedback(row) {
      const { error } = await supabase.from('answer_feedback').upsert(row, { onConflict: 'answer_id' });
      if (error) throw new Error(`평가 저장 실패: ${error.message}`);
    },
  };
}

// ─── 평가 요청 처리 ───
type Extra = { fb?: unknown; aid?: unknown; v?: unknown; r?: unknown };
export function isFeedbackRequest(payload: unknown): boolean {
  // deno-lint-ignore no-explicit-any
  return Boolean((payload as any)?.action?.clientExtra?.fb);
}

type SaveResult = { askReason: boolean };

// 저장: 본인이 받은 답변(conversations 행의 user_id 일치)만. 질문·답변도 함께 복사해 대화가 지워져도 남게.
// 이유 버튼은 rating='down'을 함께 저장한다(👎 저장 실패·중간에 👍로 바뀐 경우에도 값이 맞게).
async function saveFeedback(store: FeedbackStore, userId: string, aid: number, v: string | null, r: ReasonCode | null): Promise<SaveResult> {
  const ans = await store.getAnswer(aid);
  if (!ans || ans.role !== 'assistant' || ans.user_id !== userId) {
    console.warn(`평가 무시: 본인 답변이 아님 또는 없는 답변 (aid=${aid})`);
    return { askReason: false };
  }
  const question = await store.getQuestion(userId, aid);
  const base = { answer_id: aid, question, answer: ans.content, updated_at: new Date().toISOString() };
  if (r) {
    await store.upsertFeedback({ ...base, rating: 'down', reason: r });
    return { askReason: false };
  }
  if (v === 'up') {
    await store.upsertFeedback({ ...base, rating: 'up', reason: null });
    return { askReason: false };
  }
  // 👎 — 이유를 이미 받았으면 유지하고 다시 묻지 않는다
  const prev = await store.getFeedback(aid);
  const prevReason = prev?.rating === 'down' && prev.reason && prev.reason in REASONS ? prev.reason as ReasonCode : null;
  await store.upsertFeedback({ ...base, rating: 'down', reason: prevReason });
  return { askReason: !prevReason };
}

export type FeedbackOptions = {
  blockId?: string;
  waitUntil?: (p: Promise<unknown>) => void;
  timeoutMs?: number;
};

// 카카오 스킬 응답(JSON)을 돌려준다 — useCallback 없음. 저장 실패해도 안내는 정상으로 나가고 오류는 로그에만.
export async function handleFeedbackRequest(payload: unknown, store: FeedbackStore, opts: FeedbackOptions = {}) {
  // deno-lint-ignore no-explicit-any
  const p = payload as any;
  const extra: Extra = p?.action?.clientExtra ?? {};
  const userId = String(p?.userRequest?.user?.id ?? '');
  const aid = Number(extra.aid);
  const v = extra.v === 'up' || extra.v === 'down' ? extra.v : null;
  const r = typeof extra.r === 'string' && extra.r in REASONS ? extra.r as ReasonCode : null;

  const respond = (text: string, quickReplies?: QuickReply[]) => ({
    version: '2.0',
    template: { outputs: [{ simpleText: { text } }], ...(quickReplies ? { quickReplies } : {}) },
  });
  if (!userId || !Number.isInteger(aid) || aid <= 0 || (!v && !r)) {
    console.warn(`평가 요청 형식 오류: ${JSON.stringify(extra)}`);
    return respond(MSG_UP);
  }

  const saving = saveFeedback(store, userId, aid, v, r)
    .catch((e) => { console.error('평가 저장 오류:', e?.message ?? e); return null; });
  const timeoutMs = opts.timeoutMs ?? SAVE_TIMEOUT_MS;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const TIMEOUT = Symbol('timeout');
  const result = await Promise.race([
    saving,
    new Promise<typeof TIMEOUT>((res) => { timer = setTimeout(() => res(TIMEOUT), timeoutMs); }),
  ]);
  clearTimeout(timer);
  if (result === TIMEOUT) {
    console.warn(`평가 저장이 ${timeoutMs}ms 안에 끝나지 않아 안내부터 보냄 (aid=${aid})`);
    opts.waitUntil?.(saving);
  }

  if (r) return respond(MSG_DOWN_DONE);
  if (v === 'up') return respond(MSG_UP);
  // 👎 — 저장이 끝났으면 그 결과로, 실패·시간 초과면 이유를 묻는다(한 번 더 물어도 덮어쓰기라 값은 맞음)
  const askReason = result === TIMEOUT || result === null ? true : result.askReason;
  return askReason && opts.blockId
    ? respond(MSG_ASK_REASON, reasonQuickReplies(aid, opts.blockId))
    : respond(MSG_DOWN_DONE);
}
