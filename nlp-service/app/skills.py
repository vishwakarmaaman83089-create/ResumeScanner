"""Find skills in text using data/skills.json."""
import json, pathlib, re
from functools import lru_cache

DATA = pathlib.Path(__file__).resolve().parent.parent / "data"
SKILLS = json.loads((DATA / "skills.json").read_text())
RELATIONS = json.loads((DATA / "relations.json").read_text())
# Ordinary English words: only match these with a capital letter
CASE_SENSITIVE = {"Go", "Excel", "React", "Ruby", "Express", "Flask", "Rails"}

@lru_cache(maxsize=2000)
def _pattern(term: str):
    flags = 0 if term in CASE_SENSITIVE else re.I
    return re.compile(r"(?<![\w+#])" + re.escape(term) + r"(?![\w+#]|\.js\b)", flags)

def canonical(name: str) -> str:
    n = name.strip()
    for skill, info in SKILLS.items():
        if n.lower() in (skill.lower(), *info["aliases"]):
            return skill
    return n

def category(skill: str) -> str:
    return SKILLS.get(skill, {}).get("category", "other")

def positions(skill: str, line: str) -> list:
    out = []
    for term in [skill, *SKILLS.get(skill, {}).get("aliases", [])]:
        term = {"rails": "Rails"}.get(term, term)
        out += [m.start() for m in _pattern(term).finditer(line)]
    return sorted(set(out))

def proving_skills(skill: str) -> list:
    """The skill itself plus others whose use proves it (Django work proves Python)."""
    return [skill] + [s for s, i in SKILLS.items() if skill in i["proves"]]

def find_all(line: str) -> list:
    return [s for s in SKILLS if positions(s, line)]
