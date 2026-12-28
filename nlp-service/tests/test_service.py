import json, pathlib, sys
from datetime import date
ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from fastapi.testclient import TestClient
from app.claims import check_skill, verify_claims
from app.extract import split_sections
from app.main import app
from app.pipeline import analyze_batch
from app.scoring import parse_job, years_of_experience
from app.skills import find_all

JOB = parse_job((ROOT / "samples/job.txt").read_text())
FILES = [(p.name, p.read_bytes()) for p in sorted((ROOT / "samples").iterdir()) if p.suffix in (".pdf", ".docx")]
OPEN = {c["filename"].split("_")[0]: c for c in analyze_batch(FILES, JOB, blind=False)["candidates"]}
def sec(t): return split_sections(t)

def test_job_parsing():
    kinds = {r["skill"]: r["type"] for r in JOB["requirements"]}
    assert kinds == {"Python": "must", "Django": "must", "SQL": "must", "REST API": "must", "Docker": "nice", "AWS": "nice"}
    assert JOB["min_years"] == 2

def test_ranking_order():
    assert sorted(OPEN, key=lambda k: OPEN[k]["rank"]) == ["asha", "kabir", "rohan", "neha", "meera"]

def test_unsupported_claims_use_neutral_wording():
    c = {x["skill"]: x for x in OPEN["rohan"]["claims"]}
    assert c["Python"]["status"] == "Evidence not found" and c["Python"]["claimed_level"] == "Expert"
    assert c["Machine Learning"]["status"] == "Limited evidence" and c["Machine Learning"]["claimed_level"] == "Advanced"
    text = json.dumps(OPEN["rohan"]).lower()
    assert not any(w in text for w in ("lying", "fake", "false claim", "dishonest"))

def test_hidden_talent_java_example():
    assert OPEN["neha"]["hidden_talent"]["recommendation"].startswith(
        "Potential candidate: has relevant programming fundamentals through Java and Data Structures. Needs Python, Django, SQL")
    assert OPEN["meera"]["hidden_talent"] is None and OPEN["asha"]["hidden_talent"] is None

def test_listed_only_java_is_not_hidden_talent():
    r = analyze_batch([("a.txt", b"Some Person\nSkills\nJava, Data Structures, Problem Solving, Git")], JOB)
    assert r["hidden_talent"] == []

def test_wanting_to_learn_is_not_a_claim():
    assert "Python" not in [c["skill"] for c in OPEN["neha"]["claims"]]
    assert check_skill("Python", sec("Experience\nHad no experience with Python"))["points"] == 0

def test_related_tool_proves_skill():
    c = check_skill("SQL", sec("Projects\nBuilt a shop using MySQL"))
    assert c["points"] == 75 and c["evidence"][0]["via"] == "MySQL"

def test_skill_names_do_not_overlap():
    assert find_all("JavaScript") == ["JavaScript"]
    assert find_all("I excel when I go to work and react fast") == []
    assert set(find_all("C++, C# and Node.js.")) == {"C++", "C#", "Node.js"}

def test_levels():
    s = sec("Skills\nPython (Expert), Java, Docker - Beginner")
    assert {c["skill"]: c["claimed_level"] for c in verify_claims(s)} == {"Python": "Expert", "Java": None, "Docker": "Beginner"}

def test_overlapping_jobs_counted_once():
    assert years_of_experience(["Jan 2020 - Jan 2022", "Jan 2021 - Jan 2023"], date(2026, 1, 1)) == 3.0
    assert years_of_experience(["06/2024 - Present"], date(2026, 6, 1)) == 2.0

def test_unrelated_job_years_do_not_count():
    assert OPEN["rohan"]["years"] > 3 and OPEN["rohan"]["relevant_years"] == 0
    assert OPEN["neha"]["relevant_years"] > 3      # Java is related to Python

def test_blind_mode_leaks_nothing():
    text = json.dumps(analyze_batch(FILES, JOB, blind=True)).lower()
    for secret in ("asha", "verma", "rohan", "neha", "kabir", "meera", "example.com", "90000", "riverdale", "lakeview", "hillside", "greenfield", "coastal", '"she'):
        assert secret not in text, secret

def test_api():
    api = TestClient(app)
    assert api.get("/health").json() == {"status": "ok"}
    job = api.post("/parse-job", json={"text": "Python and Django"}).json()
    up = [("files", f) for f in FILES] + [("files", ("bad.pdf", b"junk")), ("files", ("x.exe", b"junk"))]
    r = api.post("/analyze", files=up, data={"job": json.dumps(job)}).json()
    assert len(r["candidates"]) == 5 and len(r["errors"]) == 2
    assert api.post("/analyze", files=up, data={"job": "{}"}).status_code == 422

def test_blind_view_matches_full_view_and_leaks_nothing():
    for c in OPEN.values():
        v = c["blind_view"]
        assert [len(x["evidence"]) for x in v["claims"]] == [len(x["evidence"]) for x in c["claims"]]
        assert c["identity"]["name"].split()[0].lower() not in json.dumps(v).lower()

def test_summaries():
    assert OPEN["asha"]["summary"].endswith("Proof found for every must-have.")
    assert "Flask, which transfers to Django" in OPEN["kabir"]["summary"]
    assert "Java and Data Structures, which transfers to Python" in OPEN["neha"]["summary"]
    assert "no job or project shows them" in OPEN["rohan"]["summary"]
    assert OPEN["meera"]["summary"] == "None of the must-have skills were found."

def test_name_is_hidden_wherever_it_appears():
    for top in ("Tara Bose\ntara@example.com", "Tara Bose | tara@example.com | +91 90000 11111", "TARA BOSE\nBackend Developer", "Name: Tara Bose"):
        text = top + "\nProjects\nPython site at github.com/tarabose by Tara Bose\nReferences\nTara Bose"
        out = analyze_batch([("tara.txt", text.encode())], JOB, blind=False)["candidates"][0]
        assert out["identity"]["name"].lower() == "tara bose", top
        assert "tara" not in json.dumps(out["blind_view"]).lower(), top

def test_all_skills_finds_work_that_was_never_listed():
    r = analyze_batch([("a.txt", b"Some Person\nWork Experience\nBuilt payment modules in Java for a bank\nSkills\nGit")], JOB)
    assert r["candidates"][0]["skills"] == {"Java": 100, "Git": 40}
