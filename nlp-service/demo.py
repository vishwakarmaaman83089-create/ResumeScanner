"""Rank the sample resumes in the terminal.  python demo.py [--show-names]"""
import pathlib, sys
from app.pipeline import analyze_batch
from app.scoring import parse_job
sys.stdout.reconfigure(encoding="utf-8")
folder = pathlib.Path(__file__).parent / "samples"
job = parse_job((folder / "job.txt").read_text(encoding="utf-8"))
files = [(p.name, p.read_bytes()) for p in sorted(folder.iterdir()) if p.suffix in (".pdf", ".docx")]
out = analyze_batch(files, job, blind="--show-names" not in sys.argv)
print("JOB:", ", ".join(f"{r['skill']} ({r['type']})" for r in job["requirements"]), f"| {job['min_years']}+ years\n")
for c in out["candidates"]:
    print(f"#{c['rank']}  {c.get('identity', {}).get('name') or c['label']}: {c['score']}/100, {c['relevant_years']} relevant years ({c['years']} total)")
    for r in c["requirements"]:
        proof = f'  "{r["evidence"][0]["line"][:75]}"' if r["evidence"] else ""
        print(f"     {r['points']:>3}  {r['skill']:<10} {r['status']}{proof}")
    for x in c["claims"]:
        if x["status"] != "Evidence found":
            print(f"     CLAIM  {x['claim']}: {x['message']}")
    if c["hidden_talent"]:
        print("     HIDDEN TALENT ", c["hidden_talent"]["recommendation"])
    print()
for e in out["errors"]:
    print("Could not read", files[e["file_index"]][0], "-", e["error"])
