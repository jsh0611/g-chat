// 되묻기 표 — "시설이 여러 곳인 주제"를 한 곳에서 관리한다 (2026-12, 2차 피드백 3단계).
//
// 동작:
//   1. 질문(원래 질문 + 재작성 질문)에 주제어가 있고, 원래 질문과 최근 대화(이번 세션)에 시설 이름이 없으면 검색 전에 되묻는다.
//      시설 이름은 버튼(quickReplies)으로도 준다. 앞에서 시설을 말했으면 되묻지 않는다.
//      재작성 질문 속 시설 이름은 판단에 쓰지 않는다(재작성기가 없던 이름을 넣는 일이 있음 — 넣으면 경고 로그만).
//   2. 직전 챗봇 답변이 이 표의 되묻기 문구이고(이번 세션 안 — 30분 넘게 지났으면 history 에 없어 새 질문), 사용자가
//      - 선택지를 말하면(버튼·"추암이요"·번호) → 검색 질문 = 고른 시설 이름 + 되묻기 직전 사용자 질문 (LLM 재작성에 맡기지 않음)
//      - 선택지가 아니고 모른다/둘 다/"응"/같은 주제를 다시 물으면 → 다시 묻지 않고 시설별로 나눠 짧게 답한다
//      - 그 밖의 새 질문이면 → 그 질문에 답한다(같은 주제를 이번에 다시 되묻지 않음)
//   3. 되묻는 답변에는 평가 버튼을 붙이지 않는다(되묻기 버튼과 한 답변에 함께 붙지 않게 — index.ts finish).
//
// 되묻기 문구의 마지막 줄은 물음표로 끝나지 않게 둔다 — "응" 이어가기(endsWithQuestion)가 되묻기를 제안으로 보지 않게.
// 되묻기 문구에는 전화번호를 넣지 않는다(부서 확인 중인 번호가 있다).

// mention: 챗봇 답변에서 이 시설을 말했다고 보는 말 — 챗봇 답변은 그 주제의 시설이 한 곳만 나왔을 때만 "시설이 정해졌다"로 본다
export type ClarifyOption = { label: string; name: string; alias: RegExp; mention: RegExp };
export type ClarifyTopic = {
  id: string;
  ask: RegExp;          // 주제어
  also?: RegExp;        // 함께 있어야 되묻는 말 (예: 캠핑장은 할인·취소·환불·쓰레기만)
  named: RegExp;        // 이미 시설 이름이 있다고 보는 말 → 되묻지 않음
  skip?: RegExp;        // 이 말이 있으면 되묻지 않음
  text: string;         // 되묻기 문구
  options: ClarifyOption[];
  note?: Record<string, string>;  // 고른 시설별로 답변 프롬프트에 덧붙일 주의
};
export type QuickReply = { label: string; action: 'message'; messageText: string };

// 수영장 — 2026-11-10 부터의 조건·문구를 그대로 옮김 (바꾸지 말 것: test_clarify_topics.js 가 원문과 비교)
export const POOL_CLARIFY = `어느 수영장을 말씀하시는지 알려주시겠어요? 동해시시설관리공단이 운영하는 수영장은 두 곳이에요.

1. 근로자종합복지회관(복지회관) 수영장 — 천곡동
2. 해오름스포츠센터 수영장 — 구미동

시설 이름으로 답해 주시면 바로 안내해 드릴게요.`;

const MANGSANG2_NOTE = '망상제2오토캠핑장은 망상오토캠핑리조트와 다른 시설입니다. 망상오토캠핑리조트 자료(부서 표준답변 포함)의 할인·취소·환불 내용을 망상제2오토캠핑장에 옮겨 쓰지 마세요. 망상제2오토캠핑장 이름이 적힌 자료만 쓰고, 없으면 확인이 어렵다고 말한 뒤 [공식 문의 전화]의 망상 제2오토캠핑장 번호를 안내하세요.';

export const TOPICS: ClarifyTopic[] = [
  {
    id: 'pool',
    ask: /수영|아쿠아로빅/,
    named: /복지회관|근로자종합|해오름/,
    // 바다 수영(해수욕장)이나 두 곳 모두를 원하는 질문은 되묻지 않는다
    skip: /해수욕장|바다|해변|둘 ?다|두 ?곳|모두|전부|각각/,
    text: POOL_CLARIFY,
    options: [
      { label: '복지회관 수영장', name: '근로자종합복지회관 수영장', alias: /복지회관|근로자|천곡|^\s*1\s*(번|번이요)?\s*$/, mention: /복지회관|근로자종합/ },
      { label: '해오름 수영장', name: '해오름스포츠센터 수영장', alias: /해오름|구미|^\s*2\s*(번|번이요)?\s*$/, mention: /해오름/ },
    ],
  },
  {
    id: 'camping',
    ask: /캠핑|캠프장|야영/,
    also: /할인|감면|다자녀|취소|환불|위약금|쓰레기|분리수거|음식물/,
    // 캐라반·한옥·캐빈·글램핑은 망상오토캠핑리조트 하위 시설
    named: /망상|무릉|힐링|추암|캐라반|카라반|한옥|캐빈|글램핑/,
    skip: /모두|전부|각각|캠핑장마다|캠핑장별/,
    text: `어느 캠핑장을 말씀하시는지 알려주시겠어요? 캠핑장마다 할인·취소·환불·쓰레기 배출 기준이 달라요.

1. 망상오토캠핑리조트
2. 망상제2오토캠핑장
3. 무릉힐링캠핑장
4. 추암오토캠핑장

아래 버튼을 누르시거나 캠핑장 이름으로 답해 주시면 바로 안내해 드릴게요.`,
    options: [
      // 제2캠핑장을 먼저 본다 — "망상 제2"에 '망상'도 들어 있다
      { label: '망상제2오토캠핑장', name: '망상제2오토캠핑장', alias: /제 ?2|두 ?번째|^\s*2\s*(번|번이요)?\s*$/, mention: /망상 ?제 ?2|제 ?2 ?오토캠핑장/ },
      { label: '망상오토캠핑리조트', name: '망상오토캠핑리조트', alias: /망상|^\s*1\s*(번|번이요)?\s*$/, mention: /망상(?! ?제 ?2)|캐라반|카라반|한옥|캐빈|글램핑/ },
      { label: '무릉힐링캠핑장', name: '무릉힐링캠핑장', alias: /무릉|힐링|^\s*3\s*(번|번이요)?\s*$/, mention: /무릉|힐링/ },
      { label: '추암오토캠핑장', name: '추암오토캠핑장', alias: /추암|^\s*4\s*(번|번이요)?\s*$/, mention: /추암/ },
    ],
    note: { 망상제2오토캠핑장: MANGSANG2_NOTE },
  },
  {
    id: 'tennis',
    ask: /테니스/,
    named: /웰빙|종합경기장|해오름/,
    skip: /둘 ?다|두 ?곳|모두|전부|각각/,
    text: `어느 테니스장을 말씀하시는지 알려주시겠어요? 공단이 운영하는 테니스장은 두 곳이에요.

1. 동해웰빙레포츠타운 테니스장 — 천곡동
2. 해오름스포츠타운 테니스장 — 구미동

아래 버튼을 누르시거나 시설 이름으로 답해 주시면 바로 안내해 드릴게요.`,
    options: [
      { label: '웰빙레포츠타운', name: '동해웰빙레포츠타운 테니스장', alias: /웰빙|종합경기장|천곡|^\s*1\s*(번|번이요)?\s*$/, mention: /웰빙|종합경기장/ },
      { label: '해오름스포츠타운', name: '해오름스포츠타운 테니스장', alias: /해오름|구미|^\s*2\s*(번|번이요)?\s*$/, mention: /해오름/ },
    ],
  },
  {
    id: 'parkgolf',
    ask: /파크 ?골프/,
    named: /무릉|망상|삼화/,
    skip: /둘 ?다|두 ?곳|모두|전부|각각/,
    text: `어느 파크골프장을 말씀하시는지 알려주시겠어요?

1. 동해무릉파크골프장 — 삼화동
2. 망상 파크골프장

아래 버튼을 누르시거나 시설 이름으로 답해 주시면 바로 안내해 드릴게요.`,
    options: [
      { label: '무릉 파크골프장', name: '동해무릉파크골프장', alias: /무릉|삼화|^\s*1\s*(번|번이요)?\s*$/, mention: /무릉|삼화/ },
      { label: '망상 파크골프장', name: '망상 파크골프장', alias: /망상|^\s*2\s*(번|번이요)?\s*$/, mention: /망상/ },
    ],
  },
];

// ─── 버스 (교통 질문 — 시내버스는 바로가기 버튼, 시외·고속버스는 도착지로 TAGO 조회) ───
export const BUS_CLARIFY_HEAD = '어떤 버스의 시간·요금을 찾으시나요?';
// 도착지 버튼 후보 — 실제 버튼은 TAGO 고속버스 조회로 '동해 출발 운행이 확인된' 곳만 쓴다(index.ts verifiedBusDestinations)
export const BUS_DEST_CANDIDATES = ['동서울', '서울경부', '센트럴시티', '강릉', '원주', '부산'];
export const CITY_BUS_LABEL = '시내버스';
/** 버스인데 시내·시외·고속 구분도 도착지도 없으면 되묻는다 (기차·열차 질문은 기존 도착지 되묻기)
 *  askText: 원래+재작성 질문(주제어 '버스'), namedText: 원래 질문+최근 대화(구분어 — clarifyInputs 참고) */
const BUS_KIND = /시내|시외|고속|마을|기차|열차|KTX|ktx|철도/;
// 챗봇 답변에서 버스 종류를 한 가지만 말했는지 볼 때의 구분
const BUS_KIND_GROUPS = [/시내|마을/, /시외|고속/, /기차|열차|KTX|ktx|철도/];
export function busNeedsClarify(askText: string, arr: unknown, named: NamedInput = askText): boolean {
  const n = namedContext(named);
  const decided = BUS_KIND.test(n.userText) || n.botAnswers.some((a) => onlyOne(BUS_KIND_GROUPS, a));
  return /버스/.test(askText) && !decided && !arr;
}
export function busClarify(dests: string[]): { text: string; quickReplies: QuickReply[] } {
  const destLine = dests.length
    ? `• 시외·고속버스: 가실 곳을 알려주세요. 아래 버튼(${dests.join(', ')}) 외의 도착지는 직접 입력해 주세요.`
    : '• 시외·고속버스: 가실 곳(도착지)을 직접 입력해 주세요.';
  return {
    text: `${BUS_CLARIFY_HEAD}\n\n• 시내버스: 아래 '시내버스' 버튼을 눌러 주세요.\n${destLine}\n\n오늘 기준 시간표를 바로 조회해 드릴게요.`,
    quickReplies: toQuickReplies([CITY_BUS_LABEL, ...dests]),
  };
}

// ─── 불편사항 (신고 경로·버튼을 먼저 안내하고 같은 답변에서 어느 시설인지 묻는다) ───
export const COMPLAINT_ASK_HEAD = '어느 시설을 이용하시다가 불편을 겪으셨나요?';
export const COMPLAINT_ASK = `${COMPLAINT_ASK_HEAD}\n아래 버튼에서 고르시거나, 목록에 없는 시설은 이름을 입력해 주세요. 알려주시면 그 시설의 공식 연락처를 안내해 드릴게요.`;
export const COMPLAINT_FACILITIES = [
  '망상오토캠핑리조트', '무릉계곡', '추암오토캠핑장', '천곡황금박쥐동굴', '해오름스포츠센터',
  '근로자종합복지회관', '국민체육센터', '종합경기장', '동해시종합버스터미널', '동해무릉파크골프장',
];
// 불편신고 질문에 이미 시설 이름이 있다고 보는 말
const COMPLAINT_NAMED = /망상|무릉|추암|천곡|동굴|해오름|복지회관|국민체육센터|종합경기장|웰빙|터미널|파크골프|수영장|테니스장|캠핑장|헬스장|체육관|사격장|컨벤션|한옥/;
// 챗봇 답변에서 시설을 한 곳만 말했는지 볼 때의 구분(일반 명사 '수영장·캠핑장' 등은 넣지 않음)
const COMPLAINT_PLACE_GROUPS = [/망상/, /무릉/, /추암/, /천곡|동굴/, /해오름/, /복지회관|근로자종합/, /국민체육센터/, /종합경기장|웰빙/, /터미널/, /사격장/, /컨벤션/];
// named: 원래 질문 + 최근 대화(clarifyInputs 의 namedCtx). 사용자 말은 시설 이름이 하나라도 있으면, 챗봇 답변은 한 곳만 나왔을 때만 정해진 것으로 본다
export const complaintNeedsClarify = (named: NamedInput) => {
  const n = namedContext(named);
  return !COMPLAINT_NAMED.test(n.userText) && !n.botAnswers.some((a) => onlyOne(COMPLAINT_PLACE_GROUPS, a));
};

// ─── 공통 ───
export const toQuickReplies = (labels: string[]): QuickReply[] =>
  labels.slice(0, 10).map((l) => ({ label: l.slice(0, 14), action: 'message', messageText: l }));

export const topicQuickReplies = (t: ClarifyTopic) => toQuickReplies(t.options.map((o) => o.label));

/**
 * 되묻기가 필요한 주제 (없으면 null). skipIds: 이번 차례에 다시 묻지 않을 주제
 *   askText  : 주제어(ask·also)를 보는 글 = 원래 질문 + 재작성 질문 (앞 대화의 주제를 이어받을 수 있게)
 *   namedText: "시설 이름이 이미 있다"(named)·"모두/둘 다"(skip)를 보는 글 = 원래 질문 + 최근 대화(이번 세션)만.
 *              재작성 질문은 보지 않는다 — 재작성기가 앞 대화에 없던 시설 이름을 넣어 되묻기가 빠진 일이 있었다
 *              (2026-12-28 19:45 운영, "캠핑장 다자녀 할인" → 재작성 질문에 망상오토캠핑리조트). clarifyInputs 로 만든다.
 */
export function clarifyTopicFor(askText: string, skipIds: Set<string> = new Set(), named: NamedInput = askText): ClarifyTopic | null {
  const n = namedContext(named);
  for (const t of TOPICS) {
    if (skipIds.has(t.id)) continue;
    if (!t.ask.test(askText) || (t.also && !t.also.test(askText))) continue;
    // 사용자 말: 시설 이름이 하나라도 있으면 정해짐 / 챗봇 답변: 그 주제의 시설이 한 곳만 나왔을 때만 정해짐(여러 곳 나열 뒤엔 되묻는다)
    const decided = t.named.test(n.userText) || n.botAnswers.some((a) => onlyOne(t.options.map((o) => o.mention), a));
    // "모두/둘 다"(skip)는 사용자 말로만 본다
    if (!decided && !(t.skip?.test(n.userText))) return t;
  }
  return null;
}

/** 시설 이름 판단 글: 사용자 말(원래 질문 + 최근 사용자 발화)과 최근 챗봇 답변(되묻기 답변 제외). 문자열이면 사용자 말로만 본다 */
export type NamedContext = { userText: string; botAnswers: string[] };
type NamedInput = NamedContext | string;
const namedContext = (n: NamedInput): NamedContext => (typeof n === 'string' ? { userText: n, botAnswers: [] } : n);
/** 이 답변에서 groups 중 정확히 한 가지만 나왔는가 */
const onlyOne = (groups: RegExp[], text: string) => groups.filter((g) => g.test(text)).length === 1;

type HistoryRow = { role: string; content: string };

/**
 * 최근 대화의 글 (이번 세션 — session.ts: 직전 대화와 30분 넘게 떨어진 앞 대화는 history 에 없다).
 * "(N시간 전 대화)" 표시 행을 빼는 검사는 예전 형식 대비 방어용으로 남겨 둔다.
 * withClarify=false 면 되묻기 답변은 뺀다(선택지로 모든 시설 이름을 늘어놓아 "이미 시설을 말함"으로 읽히므로).
 */
export function recentContext(history: HistoryRow[], withClarify = false): string {
  return history
    .filter((h) => !AGED_RE.test(String(h.content ?? '')))
    .filter((h) => withClarify || h.role !== 'assistant' || !isClarifyAnswer(h.content))
    .map((h) => String(h.content ?? ''))
    .join('\n');
}

/** 되묻기 판단에 넣을 글 (clarifyTopicFor·busNeedsClarify·complaintNeedsClarify 공통)
 *  askText: 주제어용(원래+재작성 질문) / namedCtx: 시설 이름용(원래 질문+최근 사용자 발화, 최근 챗봇 답변 — 이번 세션, 되묻기 답변 제외) */
export function clarifyInputs(userMessage: string, searchQuery: string, history: HistoryRow[]): { askText: string; namedCtx: NamedContext } {
  const recent = history.filter((h) => !AGED_RE.test(String(h.content ?? '')));
  const userText = [userMessage, ...recent.filter((h) => h.role === 'user').map((h) => String(h.content ?? ''))].join('\n');
  const botAnswers = recent.filter((h) => h.role === 'assistant' && !isClarifyAnswer(h.content)).map((h) => String(h.content ?? ''));
  return { askText: `${userMessage} ${searchQuery}`, namedCtx: { userText, botAnswers } };
}

// 시설 이름 — 재작성 질문에 새로 들어온 이름을 찾을 때 쓴다(일반 명사 '수영장·캠핑장' 등은 넣지 않음)
const FACILITY_NAME_RE = /망상|무릉|힐링|추암|캐라반|카라반|한옥|캐빈|글램핑|복지회관|근로자종합|해오름|웰빙|종합경기장|삼화|천곡|국민체육센터|터미널|사격장|컨벤션/g;

/** 재작성 질문에만 있고 원래 질문·최근 대화(되묻기 답변 포함)에는 없는 시설 이름 — 경고 로그용(검색 질문은 바꾸지 않음) */
export function introducedFacilityNames(searchQuery: string, userMessage: string, history: HistoryRow[]): string[] {
  const context = `${userMessage}\n${recentContext(history, true)}`;
  return [...new Set(searchQuery.match(FACILITY_NAME_RE) ?? [])].filter((n) => !context.includes(n));
}

// 되묻기 뒤 "모르겠어요/둘 다/응" → 시설별로 나눠 답하기
const DONT_KNOW = /모르|몰라|아무|상관 ?없|둘 ?다|두 ?곳|모두|전부|다 ?알려|각각|전체/;
const BARE_ACCEPT = /^\s*(응+|웅|어+|ㅇㅇ+|ㅇㅋ|넹?|네+|예|그래|좋아(요)?|오케이|ok|okay|알려\s?줘(요)?|알려\s?주세요)\s*[.!~ㅎㅋ^]*\s*$/i;

export type FollowUp =
  | { kind: 'pick'; topicId: string; name: string; note?: string }
  | { kind: 'split'; topicId: string; names: string[] }
  | { kind: 'other'; topicId: string };

/**
 * 직전 챗봇 답변(history 의 content (이번 세션 — session.ts: 직전 대화와 30분 넘게 떨어진 앞 대화는 history 에 없다))이
 * 이 표의 되묻기면, 이번 사용자 발화를 어떻게 이어받을지 돌려준다. 되묻기가 아니면 null.
 * "(N시간 전 대화)" 표시가 붙은 답변을 null 로 보는 검사는 예전 형식 대비 방어용으로 남겨 둔다.
 */
export const AGED_RE = /^\(\d+(시간|일) 전 대화\)\s*/;

/** 이 답변이 되묻기(이 표의 주제·버스·불편사항)인가 — 시점 표시는 떼고 본다 */
export function isClarifyAnswer(answer: string | undefined): boolean {
  const a = String(answer ?? '').replace(AGED_RE, '');
  return TOPICS.some((t) => a.startsWith(t.text.split('\n')[0])) || a.startsWith(BUS_CLARIFY_HEAD) || a.includes(COMPLAINT_ASK_HEAD);
}

/** "(N시간 전 대화)" 표시가 붙은 되묻기인가 — 예전 형식 대비 방어용(지금은 session.ts 가 30분 지난 대화를 아예 읽지 않는다) */
export const isStaleClarify = (answer: string | undefined) => AGED_RE.test(String(answer ?? '')) && isClarifyAnswer(answer);

export function parseFollowUp(lastAnswer: string | undefined, userMessage: string): FollowUp | null {
  if (!lastAnswer || /^\(\d+(시간|일) 전 대화\)/.test(lastAnswer)) return null;
  const msg = userMessage.trim();
  const topic = TOPICS.find((t) => lastAnswer.startsWith(t.text.split('\n')[0]));
  if (topic) {
    const opt = topic.options.find((o) => o.alias.test(msg));
    if (opt) return { kind: 'pick', topicId: topic.id, name: opt.name, note: topic.note?.[opt.name] };
    if (DONT_KNOW.test(msg) || BARE_ACCEPT.test(msg) || topic.ask.test(msg)) {
      // 되묻기 문구에 보인 순서대로 (options 는 매칭 순서라 제2캠핑장이 먼저 있음)
      const at = (n: string) => { const i = topic.text.indexOf(n); return i < 0 ? 1e9 : i; };
      const names = topic.options.map((o) => o.name).sort((a, b) => at(a) - at(b));
      return { kind: 'split', topicId: topic.id, names };
    }
    return { kind: 'other', topicId: topic.id };
  }
  if (lastAnswer.startsWith(BUS_CLARIFY_HEAD)) {
    if (/시내/.test(msg)) return { kind: 'pick', topicId: 'bus', name: CITY_BUS_LABEL };
    const dest = BUS_DEST_CANDIDATES.find((d) => msg.includes(d));
    if (dest) return { kind: 'pick', topicId: 'bus', name: dest };
    return { kind: 'other', topicId: 'bus' };
  }
  if (lastAnswer.includes(COMPLAINT_ASK_HEAD)) {
    const fac = COMPLAINT_FACILITIES.find((f) => msg.includes(f));
    if (fac) return { kind: 'pick', topicId: 'complaint', name: fac };
    // 목록에 없는 시설 — 짧은 답(물음표 없음)은 시설 이름으로 본다
    if (!DONT_KNOW.test(msg) && !BARE_ACCEPT.test(msg) && !/[?？]/.test(msg) && msg.length <= 20) {
      return { kind: 'pick', topicId: 'complaint', name: msg.replace(/(이요|요|입니다|이에요|예요)\s*$/, '').trim() };
    }
    return { kind: 'other', topicId: 'complaint' };
  }
  return null;
}

/** 이어받기 검색 질문: 고른 시설 이름 + 되묻기 직전 사용자 질문 */
export function followUpQuery(f: FollowUp, prevQuestion: string): string | null {
  if (f.kind === 'pick') {
    if (f.topicId === 'bus') {
      return f.name === CITY_BUS_LABEL ? `동해 시내버스 시간표와 요금은 어떻게 되나요? (원래 질문: ${prevQuestion})`
        : `동해에서 ${f.name} 가는 고속버스 시간과 요금은 어떻게 되나요? (원래 질문: ${prevQuestion})`;
    }
    if (f.topicId === 'complaint') return `${f.name} 이용 중 불편사항은 어디에 문의하나요? ${f.name} 공식 연락처를 알려주세요.`;
    return `${f.name} — ${prevQuestion}`;
  }
  if (f.kind === 'split') return `${f.names.join(', ')} 각각 — ${prevQuestion}`;
  return null;
}
