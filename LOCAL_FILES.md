# 로컬 전용 파일 관리 대장

`.gitignore`로 저장소에는 올라가지 않지만 개발에 필요한 파일들의 목록입니다.
**로컬 파일을 추가/삭제하면 이 표를 함께 갱신하세요.** (새 환경 세팅 시 이 문서 기준으로 준비)

## 데이터·설정

| 파일 | 용도 | 확보 방법 |
|---|---|---|
| `.env` | Supabase·factchat 게이트웨이·임베딩·TourAPI 키 (필수 키 목록은 CLAUDE.md 참고) | 관리자에게 요청 |
| `documents.jsonl` | 크롤링 원본 데이터 3,212문서 (개인정보 포함이라 비공개) | 크롤러 재실행 또는 팀 공유 |
| `documents_camping.jsonl` | 관광지 통합예약시스템(campingkorea.or.kr) 수집 결과 — `scripts/ingest_camping.js` 입력 | `cd data-pipeline && python main.py camping` 후 `data/processed/`에서 복사 (`scripts/refresh_data.ps1`이 자동 처리) |
| `ingest_state.json` | 적재 상태 — 수집에서 안 보인 문서의 연속 미발견 횟수(2회 연속이면 삭제) | 적재 스크립트가 자동 생성·갱신. 지우면 미발견 횟수가 초기화됨 |
| `documents.jsonl.bak`, `documents_camping.jsonl.bak` | 직전 수집본 백업 (개인정보 포함) | `scripts/refresh_data.ps1`이 복사 직전에 자동 보관 |
| `doc_key_aliases.json` | 2026-10 문서 고정 키 이전용 옛 페이지 ID → 새 키 표 | 이관 때 1회 생성(생성 스크립트 `make_key_aliases.py`는 2026-11-05 삭제). 첫 적재 후엔 영향 없고, 파일이 없으면 빈 표로 동작 |
| `dedup_exclusions.json` | 중복 제거 적용 목록(고정 키 기준) — 적재 때 이 문서들은 건너뜀 | `python data-pipeline/dedup.py --apply` |
| `CLAUDE.md` | 내부 개발 가이드 (아키텍처·함정·명령어) | 팀 공유 |
| `HANDOVER.md` | 인수인계 문서 — Supabase 신규 구축 절차(스키마 SQL 포함)·계정 정리·검증 | 인계 시 직접 전달 |
| `PORTFOLIO.md` | 이력서 첨부용 프로젝트 발전 기록 (피드백→기술도입→해결 루프 서사) | 개인 보관 |
| `user-feedback/` | 사용자 피드백 원본 (스크린샷·txt) + 리포트 HTML | 팀 공유 |
| `data-pipeline/data/` | 크롤러 원본·중간 산출물(raw HTML, 파싱 JSON, documents.jsonl 등, 개인정보 포함이라 비공개) | `python main.py`로 재수집 또는 팀 공유 |

## 논문·발표·과제 자료 (`paper/`, `*.pptx`, `*.pdf`, `*.xlsx` — 전부 ignore)

| 파일 | 용도 |
|---|---|
| `paper/topic-memo.md` | 논문 주제·클레임·평가 설계 확정 메모 |
| `paper/manus_prompt.md` | 선행연구 조사용 Manus 프롬프트 |
| `paper/prior_works.csv` | 검증 완료된 선행연구 20편 (2025+, 메이저 학회) |
| `paper/prior_works_review.md` | 20편 검토 — 용도별 참고 가이드·필독 7편 |
| `public_facility_chatbot_prior_work_2025_2026.xlsx` | Manus 조사 원본 |
| `G-LAB-동해.pdf` | G-Lab 리빙랩 과제 계획서 |
| `RAG_sLLM_챗봇_논문세미나.pptx` | 논문 세미나 발표 (PPT 템플릿 원본) |
| `동해챗봇_개선사항_발표.pptx` | 피드백 개선사항 발표 자료 |

## 테스트 스크립트 (`tests/` 폴더, 저장소 루트에서 `node tests/<파일>`로 실행, `.env` 필요)

| 파일 | 검증 내용 | 기준 |
|---|---|---|
| `test_feedback.js` | 피드백 반영 종단(실제 index.ts를 로컬 Deno로 기동): 문의처 오안내·"○○에 문의" 떠넘기기 금지·상담원 말투(LLM 채점), 예약 링크(textCard webLink 버튼 주소·형식), 수영장 되묻기, 교통 조회·되묻기, 관광, 인사, 프롬프트 유출 방지, 멀티턴, 바로가기 메뉴(칭찬·불편신고·SNS·시내버스·공단 홈페이지, 오매칭 방지), 만족도 평가 버튼(본 답변만·되묻기 제외), 평가 클릭 흐름(LLM 0회·대화 미저장·"응" 이어가기 — 없는 답변 id로 보내 운영 answer_feedback에 저장 안 함), 되묻기 확대(캠핑장·테니스장·파크골프장·수영장·버스·불편사항: 되묻기 → 고르기/직접 입력/몰라요 → 답, 시설 이름 있으면 안 물음, 1시간 지난 되묻기는 새 질문, 되묻기 버튼과 평가 버튼 분리) (`npm test`, 케이스 이름을 인자로 주면 그 케이스만) | 49건: 2026-12-28 전체 48/48(3회차 47/48 — "시설 운영시간" 검색 편차, 계획 5단계 예시) + 추가 1건(관련 없는 이전 대화 뒤 캠핑장 다자녀) 단독 통과 |
| `test_clarify_topics.js` | 되묻기 표(clarify_topics.ts) 단위 테스트(LLM·DB 없음) — 수영장 문구·조건이 763a029와 같음, 주제별 되묻기 O/X, 버튼 형식, 이어받기(고르기·직접 입력·번호·몰라요·다른 질문·옛 시점 표시 방어), 버스·불편사항, 표준답변 보충(추암·망상 O, 망상제2 X), index.ts 연결, 시설 이름은 원래 질문+최근 대화(이번 세션)로만 판단·재작성기가 넣은 시설 이름 경고, 챗봇 답변은 그 주제의 시설이 한 곳만 나왔을 때만 "정해짐" | 72/72 |
| `test_menu_links.js` | 바로가기 메뉴 매칭 단위 테스트(LLM·DB 없음) — 칭찬·불편신고·SNS·시내버스·홈페이지, 오매칭 방지 | 29/29 |
| `test_feedback_rating.js` | 만족도 평가 단위 테스트(가짜 저장소, LLM·DB 없음) — 되묻기 판별, 버튼, 저장·재평가·이유, 3초 초과 시 waitUntil, CSV 내보내기 | 33/33 |
| `test_manual_faq.js` | 부서 표준답변 우선 규칙 단위 테스트(LLM·DB 없음) — received 칸, 적재 헤더·metadata, 출처 표시, 관련 FAQ 보충/끼어들기 방지, index.ts 연결·프롬프트 순서, 출처별 corrections·supersede, 4단계 추가 FAQ 보충/끼어들기 방지, 시설 칸 일치(특정 시설 이름은 FAQ 시설 칸과 같아야 보충, 수영장·테니스장 같은 일반 시설 종류만 겹치면 안 붙음), 망상 기상악화 '확인 중' FAQ(망상 태풍만 붙음), 알려진 한계 1건(박쥐 — 5단계)은 ⚠️로만 표시 | 61/61 (2026-12-28 4단계, faqs 40건 — 망상 1·2·3은 망상제2에도 붙음, 망상 4~6은 리조트만) |
| `test_session.js` | 대화 세션(session.ts) 단위 테스트(LLM·DB 없음) — 30분(SESSION_GAP_MINUTES) 간격: 29분 이어짐·31분 끊김·직전 대화와의 간격, 31분 뒤 "응"·"추암이요" 이어받지 않음, "처음으로"·"새로 시작"·"대화 초기화" 단독만 명령, 초기화 직후 앞 대화 안 씀, 초기화 문구가 바뀌어도 예전 "처음으로" 행에서 끊김, 초기화 응답 simpleText 하나(평가 버튼·useCallback 없음), index.ts 초기화 분기가 LLM 처리 전 | 23/23 (2026-12-28) |
| `test_session_live.js` | 대화 세션 실제 함수 테스트 2건(로컬 Deno, 시작 전 check_gateway.js) — "처음으로" 즉시 응답·외부 호출 0회·초기화 기록 2행, 31분 전 제안 뒤 "응" → 이어받지 않음. 테스트 행은 지움 | 2/2 (2026-12-28) |
| `check_step4_patterns.js` | 4단계 triage 케이스 패턴 점검(LLM·DB·봇 실행 없음) — must/mustNot가 표준답변·보정 후 문서에 맞는지, mustNot이 옛 오답 원문을 잡는지, 질문이 되묻기를 안 타는지, 바로가기 버튼이 붙는지 | 27/27 |
| `test_camping.js` | 캠핑 환불·추암 입실·예약 링크 (`npm run test:camping`) | 3/3 |
| `test_triage.js` | 시범운영 피드백 트리아지 회귀 101건(fix 70·hold 5·keep 26 — 2026-12-28 4단계 정보 추가 A4- 21건·문구 보완 R4- 5건·S-F9(망상 연박 부분취소, 표준답변 기대값으로 옮김)는 `triage_step4_cases.js`에서 불러옴(아직 실행 안 함, 패턴 점검은 `check_step4_patterns.js`), 2026-12-28 G-04를 G-04a 되묻기·G-04b 추암 선택 후 표준답변으로 나눠 hold→fix, 2026-12 '사실과 다른 안내' F- 7건 포함, 결과는 `logs/triage-*.json`) (`npm run test:triage`, 케이스 ID를 인자로 주면 그 케이스만) | fix·keep 전부 (hold는 부서 회신 대기라 참고용). keep S-F3(환불 방법 "카드" 누락)은 원래 있던 실패. 2026-12-28 전체 실행: fix 40/42 · hold 6/6 · keep 25/26 (F-MU5a·5b는 판정 패턴 수정 후 단독 재실행 2회 통과) |

배포 전 최소 실행 조합: 단위 테스트 5개(`test_clarify_topics`·`test_menu_links`·`test_feedback_rating`·`test_manual_faq`·`test_session`) + `npm test`(test_feedback.js — 교통·관광·인사·유출 방지·평가 포함) + `npm run test:triage` (프롬프트·검색·FAQ 변경 시), `npm run test:camping` 추가 (캠핑 적재·예약 링크 변경 시).

## 임시 스크립트 규칙

- 일회성 진단·실험 스크립트는 `*_tmp.js`로 명명 (자동 ignore됨) → **결론이 나면 바로 삭제**
- 결론은 CLAUDE.md 함정(Gotchas) 목록이나 커밋 메시지에 남기고, 스크립트 자체는 남기지 않는다

## 정리 이력

- 2026-08-19: `rag_pipeline.js`(구버전), `test_table_llm/fix.js`·`sample.txt`(종료된 표 실험), `test_connect.js`(더미 insert 위험), `diag_yoga_tmp.js`·`retest_q2_tmp.js`(일회성) 삭제
- 2026-11-05: `diag_*_tmp.js` 12개·`_src_count_tmp.js`(9월 예약 링크·검색 순위 진단, 결론 반영 완료), `backfill_chunk_hash.js`(증분 적재 전환용 청크 해시 1회 이관, 실행 완료), `data-pipeline/make_key_aliases.py`(문서 고정 키 1회 이관) 삭제
- 2026-11-05: 테스트 표에서 `test_e2e_rag.js`·`test_e2e_more.js`·`test_tour.js`·`test_tools.js` 제거 (로컬에 없음 — 이전에 삭제된 것으로 보임). 교통·관광 경로는 `test_feedback.js`가 일부 커버
- 2026-11-05: JS를 `lib/`(공용 모듈)·`scripts/`(실행)·`tests/`로 정리, 실행 명령은 `package.json` scripts(`npm run …`)로 등록
