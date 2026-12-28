"""Read a job description, work out years of experience, and score a resume."""
import re
from datetime import date
from .claims import check_skill
from .skills import RELATIONS, canonical, category, find_all, proving_skills

WEIGHTS = {"must": 3, "nice": 1}
EXPERIENCE_WEIGHT = 2
NICE = re.compile(r"nice[- ]to[- ]have|preferred|bonus|good to have|desirable|optional|(is|are|as) a plus|advantage", re.I)
MUST = re.compile(r"must[- ]have|required|requirements|essential|mandatory", re.I)

def parse_job(text):
    reqs, mode, years = {}, "must", 0
    for line in re.split(r"\n|(?<=[.;])\s+", text):
        line = line.strip()
        if not line:
            continue
        kind = "nice" if NICE.search(line) else "must" if MUST.search(line) else mode
        if len(line.split()) <= 5 and not find_all(line):    # a heading applies to the lines below it
            mode = kind
        if y := re.search(r"(\d{1,2})\s*(?:\+|-\s*\d+|to\s+\d+)?\s*(?:years?|yrs?)", line, re.I):
            years = years or int(y.group(1))
        for s in find_all(line):
            if category(s) != "soft" and reqs.get(s) != "must":
                reqs[s] = kind
    return {"requirements": [{"skill": s, "type": t, "weight": WEIGHTS[t]} for s, t in reqs.items()], "min_years": years}

MONTHS = {m: i for i, m in enumerate("jan feb mar apr may jun jul aug sep oct nov dec".split(), 1)}
_D = r"(?:([A-Za-z]{3,9})\.?,?\s+|(\d{1,2})/)?((?:19|20)\d{2})"
RANGE = re.compile(_D + r"\s*(?:-|–|—|to)\s*(?:" + _D + r"|(present|current|now|till date|today))", re.I)

def years_of_experience(lines, today=None):
    today = today or date.today()
    now = today.year * 12 + today.month
    spans = []
    def month(word, num, default):
        if num and 1 <= int(num) <= 12:
            return int(num)
        return MONTHS.get((word or "")[:3].lower(), default)
    for line in lines:
        for m in RANGE.finditer(line):
            a = int(m[3]) * 12 + month(m[1], m[2], 1)
            b = now if m[7] else int(m[6]) * 12 + month(m[4], m[5], 12 if m[1] or m[2] else 1)
            if a <= b:
                spans.append((a, min(b, now)))
    total, end = 0, 0
    for a, b in sorted(spans):          # overlapping jobs are counted once
        a = max(a, end)
        if b > a:
            total, end = total + b - a, b
    return round(total / 12, 1)

def relevant_job_lines(lines, required):
    """Keep only jobs that used a required skill or a closely related one."""
    wanted = {s for r in required for s in proving_skills(r)}
    wanted |= {x["has"] for x in RELATIONS if x["wants"] in required and x["strength"] >= 0.5}
    jobs = []
    for line in lines:                  # a line with dates starts a new job
        if RANGE.search(line) or not jobs:
            jobs.append([])
        jobs[-1].append(line)
    return [l for job in jobs if any(wanted & set(find_all(l)) for l in job) for l in job]

def score_resume(sections, job):
    checks = []
    for r in job["requirements"]:
        c = check_skill(canonical(r["skill"]), sections)
        c.update(type=r["type"], weight=r.get("weight") if r.get("weight") is not None else WEIGHTS[r["type"]])
        checks.append(c)
    years = years_of_experience(sections["experience"])
    relevant = years_of_experience(relevant_job_lines(sections["experience"], [c["skill"] for c in checks]))
    parts = [(c["points"], c["weight"]) for c in checks]
    need = job.get("min_years") or 0
    exp_points = min(100, round(100 * relevant / need)) if need else None
    if need:
        parts.append((exp_points, EXPERIENCE_WEIGHT))
    total = sum(w for _, w in parts)
    return {
        "score": round(sum(p * w for p, w in parts) / total) if total else 0,
        "years": years,
        "relevant_years": relevant,
        "experience": {"points": exp_points, "weight": EXPERIENCE_WEIGHT, "required": need} if need else None,
        "requirements": checks,
        "missing_must_haves": [c["skill"] for c in checks if c["type"] == "must" and c["points"] == 0],
    }
