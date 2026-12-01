# 작업 규칙 — vitals-care-desk

## 무엇
환자 모니터링 서비스 기획 PoC. 지원 회사 서비스 기획 지원용 개인 PoC(2026-12). 지원 마감 2026-12-20.

## 스택
- 정적 웹: 바닐라 HTML · CSS · JavaScript(ES 모듈), SVG. 외부 라이브러리 · CDN 없음. GitHub Pages(`site/`).
- 도구: Node 20+ 스크립트(`tools/`), 시험은 `node --test`.
- Figma 화면: 사용자 Figma 계정에서 AI 기능 또는 HTML 가져오기 플러그인으로 만든다(방법은 요구 인터뷰에서 확정). 포트폴리오에 "AI를 이용해 만듦"을 밝힌다.

## 규칙
- 순서: requirements.md 확인 → architecture · data-model · flows 승인 → 코드.
- 데이터는 모두 가상. 실제 회사 · 병원 · 환자 이름, 로고, 실제 화면처럼 보이는 내용을 넣지 않는다. 화면에 "개인 PoC · 가상 데이터"를 늘 표시한다.
- 의료 판단처럼 보이는 문구를 쓰지 않는다. 알람 기준값은 가상 예시임을 화면에 밝힌다.
- 회사 공개 자료는 문제 정의의 근거로만 쓰고 출처를 단다. 공개본에서는 회사 이름을 '지원 회사'로 적는다.
- 숫자는 근거(인터뷰 답 · 문서 · 관찰 · 추론) 없이 지어내지 않는다.
- 구조 · 데이터 · 흐름이 바뀌면 같은 커밋에서 문서도 고친다.
- 연락처는 README.md 연락처 절에만 둔다(공통 규칙 E-6).

## AI 서비스 공통 규칙
@docs/ops/RULES_CORE.md

### 이 저장소의 AI 운영 정보
- 종류: 정적 시연 → 핵심 사본(`--core`, v3.4). 사본은 직접 고치지 않는다. 맞는지 보기: `python C:\Users\User\Documents\ai-service-rules\tools\sync_rules.py C:\dev\vitals-care-desk --check`
- 모델(LLM) 호출: 없음(요구 Q7에서 정함). 알람 넘김 · 묶어 보기는 코드 워크플로(A-1). 나중에 AI 기능을 넣으면 자율 단계 L0~L1부터(A-3), 평가 폴더를 그때 만든다(D-1).
- 이어서 하기: docs/STATUS.md — 세션을 시작하면 먼저 읽고, 결정이 나면 바로 고친다(M-2)
- 규칙 표(정본): site/config/rules.json — 넘김 단계 시간 · 감시 공백 기준 · 묶어 보기 시간 · 알람 예시 기준값은 여기서만 바꾼다(B-4). 모두 가상 예시값
- 숫자: 지표(확인 시간 중앙값 · 비율 · 사용률)는 site/js/calc/ 에서만 계산, 독립 검산은 tools/verify.* (N-3)
- 출력 검사: 가상 데이터 · 지표 화면이 0건 · 형식 깨짐 · 숫자 불일치면 실패로 본다(E-2)
- 조용한 실패 자리: '미확인 사건' 목록(요구 A4) — 화면과 문서 모두 한 곳(E-4)
- 공개 전: `python C:\Users\User\Documents\ai-service-rules\tools\pii_scan.py C:\dev\vitals-care-desk` 위반 0건(RULES E-6, 전체 규칙이지만 공개 저장소라 적용)
- 공개 전: `npm run check`는 로컬에서 돌린다. 회사 · 제품 이름 금지어는 `docs/private/banned-words.json`(비공개)에 두고, GitHub 검사(`.github/workflows/pages.yml`)는 그 목록 없이 공통 규칙만 본다.
- 배포: `main`에 올리면 검사 작업(시험 · 이름 검사 → 올리기)과 배포 작업(`needs`로 분리)이 돈다.
- "확인 · 검산 · 시험했다"는 실제로 돌린 명령과 결과가 있을 때만 쓴다(F-4)

## 자주 쓰는 명령
- 미리보기: `python -m http.server 8797 --directory site`
- 시험: `npm test`
- 문서 검사: `python "C:/dev/workspace-igm/self study/ref-project/sdd/99_toolchain/01_automation/doc_lint.py" ears docs/requirements.md --strict`
