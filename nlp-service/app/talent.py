"""Hidden talent finder: people below the main cut-off with proven, transferable skills."""
from .claims import FOUND, check_skill
from .skills import RELATIONS, category

MAIN_CUTOFF = 60      # at or above this score the main ranking already shows them well
MIN_STRENGTH = 0.6    # how closely related a skill must be to count
MIN_COVERAGE = 0.25    # share of must-haves matched directly or by a transferable skill

def join(items):
    items = list(items)
    return items[0] if len(items) == 1 else ", ".join(items[:-1]) + " and " + items[-1]

def find_hidden_talent(sections, result):
    if result["score"] >= MAIN_CUTOFF:
        return None
    transferable, gaps, covered = [], [], 0
    musts = [r for r in result["requirements"] if r["type"] == "must"]
    for r in musts:
        if r["status"] == FOUND:
            covered += 1
            continue
        related = []
        for rel in (x for x in RELATIONS if x["wants"] == r["skill"]):
            c = check_skill(rel["has"], sections)
            if c["status"] == FOUND:         # only skills backed by a job or project count
                related.append({"skill": rel["has"], "strength": rel["strength"], "evidence": c["evidence"][0]})
        related.sort(key=lambda x: -x["strength"])
        if related and related[0]["strength"] >= MIN_STRENGTH:
            covered += 1
            transferable.append({"needs": r["skill"], "from": related[:3]})
        else:
            gaps.append({"skill": r["skill"], "listed": r["listed"]})
    if not transferable or covered / len(musts) < MIN_COVERAGE:
        return None
    sources = list(dict.fromkeys(f["skill"] for t in transferable for f in t["from"]))
    areas = list(dict.fromkeys(category(t["needs"]) for t in transferable))
    train = [t["needs"] for t in transferable] + [g["skill"] for g in gaps if not g["listed"]]
    ask = [g["skill"] for g in gaps if g["listed"]]
    text = f"Potential candidate: has relevant {join(areas)} fundamentals through {join(sources)}."
    text += f" Needs {join(train)} training."
    if ask:
        text += f" Ask about {join(ask)}, which the resume lists without evidence."
    return {"recommendation": text, "sources": sources, "transferable": transferable, "gaps": [g["skill"] for g in gaps]}
