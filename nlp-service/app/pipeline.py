"""Run every step on a batch of resumes and rank them."""
from .blind import find_identity, redact_sections, redact_tree
from .claims import all_skills, verify_claims
from .extract import ResumeError, read_text, split_sections
from .scoring import score_resume
from .summary import summarize
from .talent import find_hidden_talent

def analyze_batch(files, job, blind=True):
    """files: list of (filename, bytes). `file_index` lets the caller match results to uploads."""
    results, errors = [], []
    for i, (filename, data) in enumerate(files):
        try:
            text = read_text(filename, data)
        except ResumeError as e:
            errors.append({"file_index": i, "error": str(e)})
            continue
        sections = split_sections(text)
        identity = find_identity(sections, text)
        r = {"file_index": i, "label": f"Candidate {i + 1}", **score_resume(sections, job)}
        r["claims"] = verify_claims(sections)
        r["hidden_talent"] = find_hidden_talent(sections, r)
        r["summary"] = summarize(r)
        r["skills"] = all_skills(sections)
        if blind:
            r = redact_tree(r, identity["name"])
            r["resume"] = redact_sections(sections, identity["name"])
        else:
            # The backend stores both versions, so a recruiter can switch without analysing again
            hidden = redact_tree({k: r[k] for k in ("requirements", "claims", "hidden_talent")}, identity["name"])
            hidden["resume"] = redact_sections(sections, identity["name"])
            r.update(identity=identity, filename=filename, resume=sections, blind_view=hidden)
        results.append(r)
    results.sort(key=lambda r: (-r["score"], len(r["missing_must_haves"]), r["file_index"]))
    for n, r in enumerate(results, 1):
        r["rank"] = n
    return {"blind": blind, "job": job, "candidates": results, "errors": errors,
            "hidden_talent": [r["label"] for r in results if r["hidden_talent"]]}
