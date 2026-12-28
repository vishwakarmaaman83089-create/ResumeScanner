"""Claim verification: is each claimed skill supported by the rest of the resume?
It reports what the resume shows. It never judges whether a candidate is honest."""
import re
from .skills import SKILLS, category, find_all, positions, proving_skills

FOUND, LIMITED, NOT_FOUND = "Evidence found", "Limited evidence", "Evidence not found"
POINTS = {"experience": 100, "projects": 75, "learning": 55, "listed": 40, "none": 0}

LEVELS = [
    ("Expert", r"\b(expert(ise)?|mastery|specialist)\b"),
    ("Advanced", r"\b(advanced|proficient|strong|excellent|extensive|in-depth)\b"),
    ("Intermediate", r"\b(intermediate|good|working knowledge|hands-on)\b"),
    ("Beginner", r"\b(beginner|basics?|familiar(ity)?|elementary)\b"),
]
# "Eager to learn Python" and "no experience with Python" do not show use of Python
NOT_USE = re.compile(
    r"\b(no (prior |previous )?(experience|knowledge|exposure)|not (yet )?(used|worked)|never used|without (any )?|"
    r"(eager|want|hoping|hope|keen|looking|plan|planning|aim|aiming|willing) to learn|interested in|currently learning)\b[^.;]*$", re.I)

def _uses(skill, line):
    return any(not NOT_USE.search(line[:p]) for p in positions(skill, line))

def level_word(text):
    hits = [(m.end(), name) for name, p in LEVELS for m in re.finditer(p, text, re.I)]
    return max(hits)[1] if hits else None

def claimed_level(skill, lines):
    for line in lines:
        for pos in positions(skill, line):
            after = re.match(r"[^,;(]*\(([^)]*)\)|[^,;(]{0,20}\s[-–:]\s*([^,;]*)", line[pos:])
            if after and (lv := level_word(after.group(1) or after.group(2) or "")):
                return lv
            sentence = re.sub(r"\([^)]*\)", "", re.split(r"[.;|](?=\s)", line[:pos])[-1])
            if lv := level_word(sentence):
                return lv
    return None

def find_evidence(skill, sections):
    """Lines showing the skill in use, strongest first."""
    out, seen = [], set()
    for section in ("experience", "projects", "learning"):
        for line in sections[section]:
            via = next((s for s in proving_skills(skill) if _uses(s, line)), None)
            if via and line not in seen:
                seen.add(line)
                out.append({"section": section, "line": line, "via": None if via == skill else via})
    order = ("experience", "projects", "learning")
    return sorted(out, key=lambda e: (order.index(e["section"]), e["via"] is not None))    # lines naming the skill itself come first

def check_skill(skill, sections):
    claim_lines = sections["summary"] + sections["skills"] + sections["header"]
    evidence = find_evidence(skill, sections)
    listed = any(_uses(s, l) for l in claim_lines for s in proving_skills(skill))
    level = claimed_level(skill, claim_lines)
    claim = f"{level} in {skill}" if level else skill
    kinds = {e["section"] for e in evidence}
    best = next((k for k in ("experience", "projects", "learning") if k in kinds), "listed" if listed else "none")

    if best in ("experience", "projects"):
        status = FOUND
        where = " and ".join(n for k, n in (("experience", "work experience"), ("projects", "projects")) if k in kinds)
        message = f"{skill} is supported by {where}."
        if level in ("Expert", "Advanced") and len(evidence) == 1:
            message += f" Only one line supports the claimed {level.lower()} level, so consider asking for more detail."
    elif best == "learning":
        status = LIMITED
        message = f"{skill} appears in education or certifications, but not in a job or project. Consider asking how it was used."
    elif best == "listed":
        status = NOT_FOUND
        message = f"Evidence not found in this resume for {skill}. Consider asking about it in the interview."
    else:
        status, message = "Not mentioned", f"{skill} is not mentioned in this resume."
    return {"skill": skill, "claim": claim, "claimed_level": level, "listed": listed, "status": status,
            "points": POINTS[best], "message": message, "evidence": evidence}

def all_skills(sections):
    """Every known skill in the resume with its best proof, used by smart search."""
    out = {}
    for skill in SKILLS:
        points = check_skill(skill, sections)["points"]
        if points and category(skill) != "soft":
            out[skill] = points
    return out

def verify_claims(sections):
    """Check every skill the candidate states in the summary or skills section."""
    claimed = []
    for line in sections["summary"] + sections["skills"] + sections["header"]:
        claimed += [s for s in find_all(line) if s not in claimed and category(s) != "soft" and _uses(s, line)]
    order = {NOT_FOUND: 0, LIMITED: 1, FOUND: 2}
    return sorted((check_skill(s, sections) for s in claimed), key=lambda c: order[c["status"]])
