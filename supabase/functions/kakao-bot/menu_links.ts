// 바로가기 메뉴 주소표 — 수집 자료에 없는 공단 메뉴 페이지 주소를 여기 한 곳에서 관리한다 (2026-12-20, 2차 피드백 기획 1·3·4, 터미널 1).
// 관련 질문이면 LLM이 주소를 고르지 않고 코드가 이 표의 주소로 버튼을 붙인다(index.ts applyMenuLinks).
// 주소·경로를 바꾸면 tests/test_feedback.js 의 메뉴 링크 케이스 기대값도 함께 바꾼다.

export type MenuLink = {
  id: string;
  links: { label: string; url: string }[]; // label은 카카오 버튼 이름 — 14자 이하
  path?: string;                            // 홈페이지 메뉴 경로 — 있으면 답변에 반드시 적는다
  fact: string;                             // 답변 모델에 주는 안내 문장(주소는 넣지 않는다 — 주소 자체를 물은 home만 예외)
  match: RegExp;                            // 원래 질문에 대해 검사
  exclude?: RegExp;                         // 이 패턴이 있으면 매칭하지 않는다
};

// 공단 홈페이지 첫 화면 — 이 주소만 있는 버튼은 보내지 않는다(홈페이지 주소를 물은 경우만 예외, MENU_LINKS 의 home)
export const HOME_URL = 'https://www.dhsisul.org';
export const HOME_URL_RE = /^https?:\/\/(www\.)?dhsisul\.org(\/(pages\/)?(index\.(htm|html|php))?)?\/?$/i;

// "불편"은 신고·불만의 뜻일 때만 — "무릎이 불편", "거동이 불편하신"처럼 몸이 불편하다는 뜻이면 제외.
// 단어만으로 제외하지 않는다("장애인 주차구역이 부족해서 불편했어요", "보행로가 깨져서 불편신고"는 신고).
// 신체 부위도 독립된 말일 때만("출발이 불편"의 "발"은 아님)
const WORD_START = '(?<![가-힣])';
const BODY_PART = '무릎|허리|다리|발목|발|손목|손|팔|어깨|관절|몸|거동|걸음|눈|귀|시력|청력';
const BODY_DISCOMFORT = new RegExp(`${WORD_START}(${BODY_PART})(이|가|은|는|도|이나|쪽이)?\\s?(좀|많이|조금|약간|다소)?\\s?불편`);
// "건의·항의·민원"은 독립된 말일 때만 — "물건의", "조건의", "유의사항의" 속 글자는 잡지 않는다
const COMPLAINT_WORD = new RegExp(
  `${WORD_START}(건의|항의)(?=하|해|했|할|함|합|드|사항|를|가|도|\\s|$|[.,!?])|${WORD_START}민원|${WORD_START}불만|불친절`);

export const MENU_LINKS: MenuLink[] = [
  {
    id: 'praise',
    links: [{ label: '칭찬합시다', url: 'https://www.dhsisul.org/pages/sub.htm?nav_code=new1699251289' }],
    path: '열린공단 → 고객참여 → 칭찬합시다',
    fact: '직원 칭찬은 공단 홈페이지 "칭찬합시다" 게시판에 글을 남기면 된다.',
    match: /칭찬|친절 ?직원/,
  },
  {
    id: 'complaint',
    links: [{ label: '불편사항신고', url: 'https://www.dhsisul.org/pages/sub.htm?nav_code=new1699251277' }],
    path: '열린공단 → 고객참여 → 불편사항신고',
    fact: '공단 시설 이용 중 불편사항은 공단 홈페이지 "불편사항신고" 게시판에 접수할 수 있다.',
    match: new RegExp(`불편 ?(사항|신고|접수)|불편(한|했던|하신|하셨던) ?(점|사항|일|부분)|불편(을|함을) ?(겪|느끼|느꼈|신고|접수|말씀)|불편했|${COMPLAINT_WORD.source}`),
    exclude: BODY_DISCOMFORT,
  },
  {
    id: 'sns',
    links: [
      { label: '공식 인스타그램', url: 'https://www.instagram.com/dhsisul' },
      { label: '공식 블로그', url: 'https://blog.naver.com/dhsisul' },
    ],
    fact: '공단은 공식 인스타그램과 네이버 블로그를 운영하며, 시설별 이용 안내·주요 소식·행사 및 이벤트를 올린다.',
    match: /SNS|에스엔에스|인스타|블로그/i,
  },
  {
    id: 'citybus',
    links: [{ label: '동해시 대중교통정보', url: 'https://www.donghae-pti.kr/index.php?mp=p3_1' }],
    fact: '동해시 시내버스 노선별 운행 시간은 동해시 대중교통정보 홈페이지에서 검색할 수 있다. 챗봇은 시내버스 시간표를 직접 조회하지 못한다.',
    match: /시내 ?버스|마을 ?버스|버스 ?노선|노선 ?버스|버스 ?정류장/,
    exclude: /고속|시외|KTX|기차|열차/i,
  },
  {
    id: 'home',
    links: [{ label: '공단 홈페이지', url: HOME_URL }],
    fact: '동해시시설관리공단 홈페이지 주소는 https://www.dhsisul.org 이다.',
    // 공단 홈페이지 주소를 물을 때만 — 시설·예약 홈페이지 질문은 각 시설 자료의 주소를 쓴다
    match: /(홈페이지|웹사이트|사이트)[^\n]{0,10}(주소|링크|url|어디|알려|바로 ?가기)|(주소|링크|url)[^\n]{0,6}(홈페이지|웹사이트|사이트)/i,
    exclude: /예약|예매|망상|캠핑|캠프|대관|해오름|체육|경기장|오토|한옥|추암|무릉|동굴|수영|복지회관|터미널|버스|대중교통|관광|통합/,
  },
];

export function matchMenuLinks(text: string): MenuLink[] {
  return MENU_LINKS.filter((m) => m.match.test(text) && !(m.exclude?.test(text)));
}
