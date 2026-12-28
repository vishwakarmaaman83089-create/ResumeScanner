"""One plain sentence about how a resume fits the job."""
from .claims import FOUND
from .talent import join

def summarize(r):
    musts = [q for q in r["requirements"] if q["type"] == "must"] or r["requirements"]
    proven = [q["skill"] for q in musts if q["status"] == FOUND]
    listed = [q["skill"] for q in musts if q["listed"] and q["status"] != FOUND]
    years = r["relevant_years"]
    lead = f"Has {years:g} relevant years. " if years else ""
    if len(proven) == len(musts):
        return lead + "Proof found for every must-have."
    if r["hidden_talent"]:
        t = r["hidden_talent"]
        wants = join(x["needs"] for x in t["transferable"])
        return lead + f"Proven work with {join(t['sources'])}, which transfers to {wants}."
    if proven:
        return lead + f"Proven: {join(proven)}. Not proven: {join([q['skill'] for q in musts if q['skill'] not in proven])}."
    if listed:
        text = f"Lists {join(listed)}, but no job or project shows " + ("them." if len(listed) > 1 else "it.")
        return lead + text + " Ask in the interview."
    return lead + "None of the must-have skills were found."
