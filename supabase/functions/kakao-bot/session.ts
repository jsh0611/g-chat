// 대화 세션 (2026-12-28) — 카카오는 채팅방 나가기를 알려주지 않으므로 시간 간격과 명령어로 새 대화를 구분한다.
// - 직전 대화와 SESSION_GAP_MINUTES 넘게 떨어지면 그 앞은 다른 세션: 읽을 때만 이번 세션 행을 쓰고 기록은 지우지 않는다.
// - "처음으로"·"새로 시작"·"대화 초기화"만 보내면 바로 새 대화(LLM·useCallback·평가 버튼 없음).
//   그 문답을 일반 대화 행으로 저장해 세션 경계로 쓴다(DB 스키마 변경 없음).
// 질문 재작성·답변 생성·"응" 이어가기·되묻기 이어받기·"최근 대화"·바로가기 판단 모두 이 세션 안의 대화만 본다.

/** 새 대화로 보는 간격(분) — 이 값 한 곳에서만 관리 */
export const SESSION_GAP_MINUTES = 30;

export const RESET_REPLY = '새 대화를 시작할게요. 궁금한 시설이나 내용을 편하게 말씀해 주세요.';

const RESET_COMMANDS = new Set(['처음으로', '새로시작', '대화초기화']);

/** 초기화 명령만 단독으로 보냈는가 — 앞뒤 공백·끝의 .!~ ·가운데 띄어쓰기만 무시. 다른 말이 섞이면 명령이 아니다 */
export function isResetCommand(text: unknown): boolean {
  const t = String(text ?? '').trim().replace(/[.!~]+$/, '').replace(/\s+/g, '');
  return RESET_COMMANDS.has(t);
}

export type ConversationRow = { role: string; content: string; created_at: string };
export type HistoryRow = { role: string; content: string };

/** 세션 경계(초기화 기록) 행인가 — 챗봇 행이 RESET_REPLY 이거나, 사용자 행이 초기화 명령.
 *  사용자 행도 보는 이유: 나중에 RESET_REPLY 문구를 바꿔도 예전 초기화 기록에서 끊기게 */
export const isResetRow = (r: { role: string; content: string }) =>
  (r.role === 'assistant' && r.content === RESET_REPLY) || (r.role === 'user' && isResetCommand(r.content));

/**
 * 이번 세션의 대화만 시간순으로 돌려준다. rowsNewestFirst: conversations 행(최신순).
 * 지금과 가장 최근 행, 그리고 이웃한 행 사이가 SESSION_GAP_MINUTES 를 넘으면 거기서 끊는다.
 * 초기화 기록 행에서도 끊는다(그 행은 빼고, 사용자 명령 행이면 바로 뒤의 챗봇 응답 행도 뺀다).
 */
export function currentSession(rowsNewestFirst: ConversationRow[], now: number = Date.now()): HistoryRow[] {
  const gapMs = SESSION_GAP_MINUTES * 60_000;
  const out: HistoryRow[] = [];
  let prev = now;
  for (const r of rowsNewestFirst ?? []) {
    const ts = new Date(r.created_at).getTime();
    if (!isFinite(ts) || prev - ts > gapMs) break;
    if (isResetRow(r)) {
      // 사용자 초기화 명령 바로 뒤의 챗봇 행은 그 명령의 응답(예전 문구일 수 있음)이라 함께 뺀다
      if (r.role === 'user' && out.at(-1)?.role === 'assistant') out.pop();
      break;
    }
    out.push({ role: r.role, content: r.content });
    prev = ts;
  }
  return out.reverse();
}

/** 초기화 명령에 바로 보내는 카카오 응답 — simpleText 하나만(quickReplies·useCallback 없음) */
export const resetResponseBody = () => ({
  version: '2.0',
  template: { outputs: [{ simpleText: { text: RESET_REPLY } }] },
});
