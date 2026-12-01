"""지표 5개 독립 검산 (AC-47 · 48, 공통 규칙 N-3 · E-2, ADR-0004).

JS 계산 모듈(site/js/calc)과 같은 정의(docs/data-model.md 5절)를 Python 표준 라이브러리로 따로 구현해
같은 데이터에서 다시 계산하고, JS 결과(tools/dump-metrics.mjs)와 대조한다.

사용: python -I tools/verify_metrics.py [데이터 경로]
끝 조건: 한 번 돌고 끝. 차이 1건 이상 · 데이터 0건 · 형식 깨짐이면 종료 코드 1. 자동으로 고치지 않는다.
"""
from __future__ import annotations

import json
import statistics
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TOL = 1e-9


def to_min(iso: str) -> int:
    dt = datetime.strptime(iso, "%Y-%m-%dT%H:%M").replace(tzinfo=timezone.utc)
    return int(dt.timestamp() // 60)


GAP_KINDS = ("patch_off", "signal_lost")  # 감시 공백이 되는 기기 알람(AC-20)


def build_groups(alarms, rules, acks):
    """묶음 만들기. 끝난 묶음(확인 · 미확인 사건)에는 넣지 않고(AC-56), 등급은 가장 높은 것(AC-55)."""
    win = rules["grouping"]["windowMin"]
    gap = rules["device"]["monitoringGapMin"]
    order = rules["grades"]  # 앞일수록 높은 등급
    urgent = set(rules["simultaneousGrades"])
    pat = sorted((a for a in alarms if a["category"] == "patient"), key=lambda a: (to_min(a["t"]), a["id"]))
    open_groups: dict[tuple, dict] = {}
    groups = []
    for a in pat:
        key = (a["bedId"], a["kind"])
        t = to_min(a["t"])
        g = open_groups.get(key)
        if g is not None and t - g["start"] < win:
            ack = acks.get(g["head"])
            done = (ack is not None and to_min(ack["t"]) <= t) or t >= missed_at(g, rules)
            if not done:
                if order.index(a["grade"]) < order.index(g["grade"]):
                    g["grade"] = a["grade"]
                    if a["grade"] in urgent and g["urgent"] is None:
                        g["urgent"] = t
                continue
        g = {"head": a["id"], "start": t, "grade": a["grade"], "urgent": t if a["grade"] in urgent else None}
        open_groups[key] = g
        groups.append(g)
    for a in alarms:
        if a["category"] == "device" and a["kind"] in GAP_KINDS:
            t = to_min(a["t"])
            back = to_min(a["resolvedAt"]) if a.get("resolvedAt") else None
            if back is not None and back - t < gap:
                continue
            groups.append({"head": a["id"], "start": t + gap, "grade": None, "urgent": None})
    return groups


def missed_at(g, rules):
    """보통 시간표: 1 → 2단계 2분, 2 → 3단계 3분. 긴급이 된 시각 u부터는 1+2단계 동시 · 2분 뒤 3단계(앞당기기만)."""
    e = rules["escalation"]
    s2 = g["start"] + e["stage1ToStage2Min"]
    s3 = s2 + e["stage2ToStage3Min"]
    if g["urgent"] is not None:
        s3 = min(s3, g["urgent"] + e["stage1ToStage2Min"])
    return s3 + e["stage3ToMissedMin"]


def metrics(data, rules, ward_ids, from_day, to_day):
    wards = set(ward_ids)
    beds = [b for b in data["beds"] if b["wardId"] in wards]
    bed_ids = {b["id"] for b in beds}
    day_list = [d for d in data["days"] if from_day <= d <= to_day]
    start = to_min(day_list[0] + "T00:00")
    end = to_min(day_list[-1] + "T00:00") + 24 * 60
    alarms = [a for a in data["alarms"] if a["bedId"] in bed_ids]
    raw = sum(1 for a in alarms if start <= to_min(a["t"]) < end)
    acks = {k["alarmId"]: k for k in data["acks"]}
    s12 = rules["escalation"]["stage1ToStage2Min"]
    confirm, late, decided, not_needed = [], 0, 0, 0
    for g in build_groups(alarms, rules, acks):
        if not (start <= g["start"] < end):
            continue
        ack = acks.get(g["head"])
        at = to_min(ack["t"]) if ack else None
        limit = g["start"] + s12
        if end >= limit and not (at is not None and at < limit):
            late += 1
        if at is not None and at <= end and at < missed_at(g, rules):
            confirm.append(at - g["start"])
            if ack["decision"] is not None:
                decided += 1
                if ack["decision"] == "조치 불필요":
                    not_needed += 1
    idx = [data["days"].index(d) for d in day_list]
    prescribed = sum(1 for b in beds for i in idx if b["prescribedByDay"][i])
    return {
        "confirmMedianMin": statistics.median(confirm) if confirm else None,
        "lateCount": late,
        "alarmsPerBedDay": raw / len(beds) / len(day_list) if beds and day_list else None,
        "notNeededPct": not_needed / decided * 100 if decided else None,
        "utilizationPct": prescribed / (len(beds) * len(day_list)) * 100 if beds and day_list else None,
    }


def close(a, b) -> bool:
    if a is None or b is None:
        return a is None and b is None
    return abs(float(a) - float(b)) <= TOL


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    data_path = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "site" / "data" / "ward-data.json"
    try:
        data = json.loads(data_path.read_text(encoding="utf-8"))
        rules = json.loads((ROOT / "site" / "config" / "rules.json").read_text(encoding="utf-8"))
    except (OSError, ValueError) as e:
        print(f"실패: 데이터를 읽지 못함 ({type(e).__name__})")
        return 1
    if not data.get("alarms") or not data.get("beds"):
        print("실패: 데이터 0건")
        return 1
    js = json.loads(subprocess.run(["node", str(ROOT / "tools" / "dump-metrics.mjs"), str(data_path)],
                                   capture_output=True, text=True, encoding="utf-8", check=True).stdout)
    last, first = data["days"][-1], data["days"][0]
    periods = {"today": (last, last), "week": (first, last)}
    keys = ["confirmMedianMin", "lateCount", "alarmsPerBedDay", "notNeededPct", "utilizationPct"]
    diffs, checked = [], 0
    targets = [("all", [w["id"] for w in data["wards"]], js["all"])]
    targets += [(w["id"], [w["id"]], js["wards"][w["id"]]) for w in data["wards"]]
    for name, ids, jsv in targets:
        for pk, (f, t) in periods.items():
            py = metrics(data, rules, ids, f, t)
            for k in keys:
                checked += 1
                if not close(py[k], jsv[pk][k]):
                    diffs.append((name, pk, k, py[k], jsv[pk][k]))
    if diffs:
        print("| 범위 | 기간 | 지표 | Python | JS |")
        print("|---|---|---|---|---|")
        for d in diffs:
            print("| " + " | ".join(str(x) for x in d) + " |")
        print(f"실패: 차이 {len(diffs)}건 / 대조 {checked}개")
        return 1
    print(f"통과: 지표 대조 {checked}개, 차이 0건 (범위 {len(targets)}곳 x 기간 2개 x 지표 5개)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
