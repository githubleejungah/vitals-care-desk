// 실명 · 금지어 · 의학 기준 숫자 검사 (AC-03 · 05 · 54). 공개 전에 돌린다.
// 끝 조건: 한 번 돌고 끝. 1건이라도 있으면 종료 코드 1.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, relative } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SCAN = ['site', 'README.md', 'CLAUDE.md', 'docs', 'tests', 'tools'];
// 비공개 폴더와 이 검사기 자신(금지어 목록이 들어 있음)은 건너뛴다.
const SKIP = ['docs/private', 'tools/check-names.mjs'];

// 실제 병원 이름(공개본에서 쓰지 않음)
const PUBLIC_BANNED = ['서울대병원', '삼성서울', '아산병원', '세브란스', '서울성모'];
// 지원 회사 · 제품 · 판매 협력사 · 같은 분야 회사 이름은 공개 저장소에 적지 않으려고 비공개 파일에 둔다.
// 이 파일이 없으면(예: GitHub에서 도는 검사) 공통 규칙만 검사한다 — 공개 전 검사는 로컬에서 돌린다.
const PRIVATE_LIST = join(ROOT, 'docs', 'private', 'banned-words.json');
const privateWords = existsSync(PRIVATE_LIST) ? JSON.parse(readFileSync(PRIVATE_LIST, 'utf8')) : null;
const BANNED = PUBLIC_BANNED.concat(privateWords || []);
const PHONE = /\b0\d{1,2}-\d{3,4}-\d{4}\b/;
const MED_NUMBER = /\d+\s*(bpm|mmHg|℃|°C)|SpO2\s*\d|산소포화도\s*\d/;
// '환자 ' 다음에 오는 낱말이 아래 목록이 아니면 실명 의심. 환자 표시는 '환자 A-12' 꼴만 허용.
const PATIENT_WORDS = ['알람', '표시', '정보', '단위', '모니터링', '한', '쪽', '생체신호', '알람과', '알람은', '알람을', '알람이', '알람의', '표시를', '표시는', '표시와', '정보는', '정보를', '정보가', '단위의', '이름'];
const AFTER_PATIENT = /환자\s+([가-힣]{2,4})/g;

function files(p) {
  if (SKIP.includes(p.split('\\').join('/'))) return [];
  const full = join(ROOT, p);
  if (statSync(full).isDirectory()) return readdirSync(full).flatMap((f) => files(join(p, f)));
  return /\.(html|js|mjs|json|css|md|eraser|py)$/.test(p) ? [p] : [];
}

const hits = [];
for (const f of SCAN.flatMap(files)) {
  const text = readFileSync(join(ROOT, f), 'utf8');
  for (const w of BANNED) if (text.includes(w)) hits.push([f, '금지어', w]);
  if (PHONE.test(text)) hits.push([f, '전화번호 모양', text.match(PHONE)[0].replace(/\d/g, '0')]);
  if (f.startsWith('site') && MED_NUMBER.test(text)) hits.push([f, '의학 기준 숫자', text.match(MED_NUMBER)[0]]);
  if (f.startsWith('site')) {
    for (const m of text.matchAll(AFTER_PATIENT)) if (!PATIENT_WORDS.includes(m[1])) hits.push([f, '실명 같은 환자 표시', '가림']);
  }
  if (f === 'site/data/ward-data.json' || f === join('site', 'data', 'ward-data.json')) {
    const d = JSON.parse(text);
    for (const b of d.beds) if (!/^환자 [A-F]-\d{2}$/.test(b.patientLabel)) hits.push([f, '환자 표시 형식', b.id]);
  }
}
if (hits.length) {
  for (const h of hits) console.log(h.join(' | '));
  console.log(`실패: ${hits.length}건`);
  process.exit(1);
}
console.log(`통과: 파일 ${SCAN.flatMap(files).length}개, 금지어 · 전화번호 · 의학 기준 숫자 · 실명 같은 환자 표시 0건${privateWords ? '' : ' (비공개 금지어 목록 없음 — 공통 규칙만 검사)'}`);
