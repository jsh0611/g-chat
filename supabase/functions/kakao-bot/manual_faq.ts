// 부서 표준답변(metadata.source='manual_faq', data/manual_faq.json → scripts/ingest_manual.js) 처리.
//
// 규칙(2026-12, user-feedback/feedback-2nd-plan.md 'FAQ 반영 규칙'):
//   새로 받은 FAQ가 기존 자료(이전 FAQ·공단 홈페이지·예약시스템)와 겹치면 새 FAQ를 따른다.
//   → 자료에 "[출처: 부서 표준답변 2026-12 2차]"를 붙이고(프롬프트가 이 표시를 우선한다),
//     질문과 관련된 표준답변 조각이 검색 후보에 있으면 최종 자료에서 빠지지 않게 한다.
//
// '관련' 기준 (관련 없는 FAQ가 끼어들지 않게 둘 다 만족해야 한다):
//   ① 주제: 검색 키워드 중 일반어(요금·예약·할인 등)도, 장소·시설 이름도 아닌 단어가 FAQ 제목([시설] 질문)에 있다.
//      예) '다자녀' '태풍' 'GG파크' '음식' '휴관일' — '무릉힐링캠핑장'만 겹치는 질문(입실 시간 등)엔 붙지 않는다.
//   ② 장소: 질문에 장소 이름이 있으면 그중 하나가 FAQ 본문(제목·답변)에 있다. 장소 이름이 없으면 통과.
//      예) "망상 캠핑장 다자녀 할인" → 망상이 본문("망상오토캠핑리조트는 … 없습니다")에 있어 붙는다.
//          "해오름 다자녀 할인" → 해오름이 본문에 없어 무릉·추암 다자녀 FAQ는 붙지 않는다.
//   최대 MAX_FORCED 개, 검색 순위가 높은 것부터.

export const MANUAL_SOURCE = 'manual_faq';
export const MAX_FORCED = 2;

// deno-lint-ignore no-explicit-any
type Doc = { id?: unknown; content: string; metadata?: any };

export const isManualFaq = (d: Doc) => d.metadata?.source === MANUAL_SOURCE;

/** 자료 앞에 붙이는 출처 표시. 받은 시점이 없으면 "[출처: 부서 표준답변]" */
export function manualSourceLabel(d: Doc): string {
  const r = String(d.metadata?.received ?? '').trim();
  return `[출처: 부서 표준답변${r ? ` ${r}` : ''}]`;
}

// 주제로 치지 않는 일반어 — 이런 말만 겹치면 어느 FAQ와도 겹친다
const GENERIC = new Set([
  '할인', '감면', '혜택', '무료', '요금', '이용료', '사용료', '입장료', '가격', '비용',
  '예약', '취소', '환불', '신청', '접수', '문의', '안내', '정보', '방법', '가능', '여부', '가능여부',
  '시간', '이용', '이용시간', '전화', '전화번호', '연락처', '위치', '주소', '시설', '공단', '동해시', '동해',
  '캠핑', '캠핑장', '캠프장', '오토캠핑장', '리조트', '숙박', '체육시설', '관광지',
]);

// 장소·시설 이름 (질문에서 뽑아 FAQ 본문과 맞춰 본다)
// '망상제2(오토캠핑장)'은 망상오토캠핑리조트와 다른 시설 — 먼저 맞춰 '망상'으로 읽히지 않게 한다(2026-12 3단계)
export const PLACE_RE = /망상 ?제 ?2|제2오토캠핑장|망상|무릉|추암|천곡|해오름|복지회관|국민체육센터|종합경기장|웰빙레포츠|컨벤션|두타산|베틀바위|터미널|수영장|헬스장|테니스장|축구장|풋살|족구장|파크골프|하키장|사격장|탁구장/g;

const places = (text: string) => [...new Set(text.match(PLACE_RE) ?? [])];

/** FAQ 제목 "[시설] 질문" 의 시설 부분을 이름 조각으로 (예: '무릉힐링캠핑장·추암오토캠핑장' → 두 이름) */
function facilityTokens(title: string): string[] {
  const m = title.match(/^\[([^\]]+)\]/);
  return (m?.[1] ?? '').split(/[·()\/,\s]+/).filter((t) => t.length >= 2);
}

/** 이 FAQ 조각이 질문과 관련 있는가 (위 ①·② 기준) */
export function isRelevantFaq(d: Doc, keywords: string[], question: string): boolean {
  if (!isManualFaq(d)) return false;
  const title = String(d.metadata?.title ?? '');
  const facs = facilityTokens(title);
  const topic = keywords.some((k) => {
    const w = k.trim();
    if (w.length < 2 || GENERIC.has(w)) return false;
    if (new RegExp(PLACE_RE.source).test(w)) return false;                 // 장소 이름 자체는 주제가 아님
    if (facs.some((t) => t.includes(w) || w.includes(t))) return false;  // FAQ 시설 이름과 겹치는 말도 주제가 아님
    return title.includes(w);
  });
  if (!topic) return false;
  const qPlaces = places(question);
  return qPlaces.length === 0 || qPlaces.some((p) => d.content.includes(p) || title.includes(p));
}

/**
 * 최종 자료(documents)에 없는 관련 표준답변 조각을 검색 후보(ranked, 점수 내림차순)에서 골라 돌려준다.
 * 이미 documents 에 같은 문서(doc_id)가 있으면 건너뛴다. 최대 MAX_FORCED 개.
 */
export function pickManualFaqs(ranked: Doc[], documents: Doc[], keywords: string[], question: string): Doc[] {
  const have = new Set(documents.map((d) => String(d.metadata?.doc_id ?? d.id)));
  const out: Doc[] = [];
  for (const d of ranked) {
    if (out.length >= MAX_FORCED) break;
    const key = String(d.metadata?.doc_id ?? d.id);
    if (have.has(key) || !isRelevantFaq(d, keywords, question)) continue;
    have.add(key);
    out.push(d);
  }
  return out;
}
