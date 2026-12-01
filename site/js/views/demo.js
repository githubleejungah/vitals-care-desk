// 첫 화면 · 시연 안내 (AC-07 · 49 · 50). 한눈에 보기 + 시연 줄거리 + 화면 지도.
import { esc } from './common.js';

// 시연 전체 길이: 사건 9개 + 결과 화면 1개를 지나는 동안 사건마다 규칙 표 시간만큼 머문다.
function playLength(ctx) {
  const sec = Math.round(((ctx.scenario.steps.length + 1) * ctx.rules.ui.demoStepMs) / 1000);
  return sec >= 60 && sec % 60 === 0 ? `${sec / 60}분` : sec >= 60 ? `${Math.floor(sec / 60)}분 ${sec % 60}초` : `${sec}초`;
}

export function render(root, ctx) {
  const steps = ctx.scenario.steps;
  root.innerHTML = `
  <section class="home">
    <div class="hero">
      <div>
        <p class="eyebrow">웨어러블 환자 모니터링 · 병동 알람 대응 서비스 기획 PoC</p>
        <h1>알람을 줄이지 않고, <span>놓치지 않게</span>.<br>그리고 그 결과를 병원 수입까지 잇는다.</h1>
        <p class="lead">입원 병동에서 이상 알람이 울리면 누가 · 언제까지 · 어떻게 대응했는지 남기고, 쓸데없는 알람(알람 피로)을 줄이는 화면 묶음입니다.
        판단은 간호사가 하고, 시스템은 <b>정리 · 넘김 · 기록</b>만 합니다.</p>
        <div class="hero-btns">
          <button class="primary big" id="play">▶ 시연 재생 (30분 → 약 ${playLength(ctx)} · 사건마다 ${ctx.rules.ui.demoStepMs / 1000}초)</button>
          <a class="btn-link" href="#station">간호사실부터 보기</a>
        </div>
      </div>
      <div class="hero-card">
        <div class="hc-title">3단계 넘김 · 끝이 있는 고리</div>
        <ol class="ladder">
          <li><b>1단계</b> 담당 간호사<span>2분</span></li>
          <li><b>2단계</b> 대체 담당 + 간호사실<span>3분</span></li>
          <li><b>3단계</b> 책임 간호사<span>3분</span></li>
          <li class="end"><b>미확인 사건</b> 기록 · 더 부르지 않음</li>
        </ol>
        <p class="small">시간 값은 시연 예시(병원 정책에 따라 설정)</p>
      </div>
    </div>

    <div class="screens">
      <a href="#nurse" class="scr hospital"><b>간호사 휴대</b><span>내 담당 병상 알람 · 확인 · 판정</span></a>
      <a href="#station" class="scr hospital"><b>간호사실</b><span>병상 지도 · 넘김 단계 · 감시 공백</span></a>
      <a href="#head" class="scr hospital"><b>수간호사</b><span>지표 5개 · 미확인 사건 · 기준 검토 요청</span></a>
      <div class="boundary" title="개인정보 경계 — 회사 쪽은 집계 숫자만"><span>개인정보 경계</span></div>
      <a href="#ops" class="scr company"><b>운영팀 관제</b><span>병원 · 병동 집계 · 알람 피로 순위</span></a>
      <a href="#calc" class="scr company"><b>사업 계산</b><span>사용률 → 병원 수가 수입</span></a>
    </div>

    <div class="card">
      <h3>시연 줄거리 — 가상 7병동 밤 근무 30분</h3>
      <ol class="story">${steps.map((s) => `<li><time>${esc(s.t.slice(11, 16))}</time><span>${esc(s.text)}</span></li>`).join('')}</ol>
    </div>

    <div class="cols three">
      <div class="card"><h3>누가 돈을 내나</h3><p>병원 — 의사가 모니터링을 처방하면 병원이 건강보험에 수가를 청구합니다. 수가는 <b>처방되어 쓰인 병상</b>에서만 나옵니다.</p></div>
      <div class="card"><h3>그래서 무엇을 재나</h3><p>현장(확인 시간 · 놓친 알람) · 알람 피로(병상당 하루 알람 · 조치 불필요 비율) · 매출(사용률). 다섯 숫자를 한 곳에서 계산하고 다른 언어로 다시 검산합니다.</p></div>
      <div class="card"><h3>만들지 않은 것</h3><p>AI 원인 추정 · 위험 점수(의료 판단 → 인허가 영역), 알람 기준값 바꾸기(의사 지시), 실제 기기 연동, 로그인. 다음 단계: 퇴원 뒤 재택 모니터링.</p></div>
    </div>
  </section>`;
  root.querySelector('#play').addEventListener('click', () => ctx.actions.demoReset() || ctx.actions.demoPlay());
}
