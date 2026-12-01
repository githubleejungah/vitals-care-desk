// 사업 계산 패널 (AC-41~44 · 61 · 62). 수가는 사용자 입력(가정). 숫자는 calc/business.js에서만.
// 알람 → 사용률 → 수입 연결은 가설(AS-9)이라 '가설' 표시와 검증 방법을 함께 보인다.
import { compareUtil, monthlyRevenue } from '../calc/business.js';
import { esc, fmt1, won, badge } from './common.js';

const EXAMPLE_FEE = 10000; // 손 계산 예(docs/data-model.md 5-1)와 같은 가정 입력 예. 실제 수가 아님.
let input = null;

export function render(root, ctx) {
  const { fleet } = ctx.company();
  const rules = ctx.rules;
  if (!input) input = { beds: fleet.beds, util: Number(fmt1(fleet.utilizationPct)), fee: '', example: false, compare: false };
  const feeNum = Number(input.fee);
  const ready = input.fee !== '' && feeNum > 0;
  const c = ready ? compareUtil(input.beds, input.util, feeNum, rules) : null;
  const max = c ? c.plus : 1;

  root.innerHTML = `
  <section class="calc">
    <div class="sec-head"><h2>사업 계산 — 사용률이 오르면 병원 수입은?</h2>${badge('환자 정보 없음', 'ok')}</div>
    <div class="card hypo">
      <div class="hypo-head">${badge('가설', 'assume')}<b>공개 자료로 확인하지 못한 연결입니다.</b></div>
      <div class="chain">
        <span>알람 피로 ↓</span><i>→</i><span>간호사가 기기를 계속 씀</span><i>→</i><span>처방 병상(사용률) ↑</span><i>→</i><span>병원 수가 수입 ↑</span><i>→</i><span>재주문 · 확대 설치</span>
      </div>
      <div class="hypo-check">
        <h3>검증 방법 (설치 병원에서)</h3>
        <ol>
          <li>병동마다 주 단위로 '조치 불필요' 비율 · 병상당 하루 알람 수와 사용률을 함께 모은다.</li>
          <li>알람 줄이기 조치(묶어 보기 · 기기 알람 분리)를 한 병동과 아직 하지 않은 병동의 사용률 변화를 비교한다. 비교 기간과 판단 기준은 병원 · 지원 회사가 정한다.</li>
          <li>사용률이 오르지 않으면 이 가설은 버리고, 수입 계산은 사용률만으로 본다.</li>
        </ol>
        <p class="hypo-note">이 PoC의 데이터는 가상이라 검증 결과로 쓰지 않습니다.</p>
      </div>
    </div>
    <div class="cols">
      <form class="card calc-form" id="calc-form">
        <h3>입력</h3>
        <label>설치 병상 수 <input name="beds" type="number" min="0" step="1" value="${esc(input.beds)}"></label>
        <label>사용률(%) <input name="util" type="number" min="0" max="${rules.business.maxUtilPct}" step="0.1" value="${esc(input.util)}">
          <small>가상 데이터 7일 사용률 ${fmt1(fleet.utilizationPct)}%로 채움</small></label>
        <label>병상당 하루 수가(원) ${input.example ? badge('가정', 'assume') : ''}
          <input name="fee" type="number" min="0" step="100" placeholder="가정값을 넣어 주세요" value="${esc(input.fee)}">
          <small>실제 수가는 공개 자료로 확인하지 못했습니다. 넣는 값은 모두 가정입니다.</small></label>
        <div class="row-btns">
          <button type="button" id="fill-example">가정 예시 넣기 (10,000원)</button>
          <button type="button" id="compare" class="primary" ${ready ? '' : 'disabled'}>사용률 +${rules.business.compareUtilPlusPp}%p 비교</button>
        </div>
      </form>
      <div class="card calc-out">
        <h3>결과 <small>월 = ${rules.business.daysPerMonth}일 기준 · 단위 원</small></h3>
        ${!ready ? '<p class="empty">병상당 하루 수가(가정)를 넣어 주세요.</p>' : `
        <div class="big-num">${won(c.now)}<small>월 수가 수입(지금)</small></div>
        <p class="formula">${esc(input.beds)}병상 × ${fmt1(c.utilPct)}% × ${feeNum.toLocaleString('ko-KR')}원 × ${rules.business.daysPerMonth}일</p>
        ${input.compare ? `
        <div class="cmp">
          <div class="cmp-row"><span>지금 ${fmt1(c.utilPct)}%</span><span class="bar"><i style="width:${(c.now / max) * 100}%"></i></span><b>${won(c.now)}</b></div>
          <div class="cmp-row"><span>+${rules.business.compareUtilPlusPp}%p → ${fmt1(c.plusUtil)}%${c.capped ? ' (최대 100%)' : ''}</span><span class="bar plus"><i style="width:100%"></i></span><b>${won(c.plus)}</b></div>
          <div class="diff">차이 <b>+${won(c.diff)}</b> / 월 · 연 환산 +${won(c.diff * 12)}</div>
        </div>` : ''}
        <p class="hint">병상 1개 사용이 늘 때 월 +${won(monthlyRevenue(1, 100, feeNum, rules))}(가정 수가 기준). 이 차이는 병원이 남은 병상에도 쓰고 다른 병동에 설치를 늘릴지 판단하는 근거가 될 수 있습니다.</p>`}
      </div>
    </div>
  </section>`;

  const form = root.querySelector('#calc-form');
  form.addEventListener('change', () => {
    input.beds = Number(form.beds.value);
    input.util = Math.min(Number(form.util.value), rules.business.maxUtilPct);
    input.fee = form.fee.value;
    input.example = false;
    render(root, ctx);
  });
  root.querySelector('#fill-example').addEventListener('click', () => { input.fee = String(EXAMPLE_FEE); input.example = true; render(root, ctx); });
  root.querySelector('#compare').addEventListener('click', () => { input.compare = true; render(root, ctx); });
}
