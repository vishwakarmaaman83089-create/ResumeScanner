# Resume analysis service (Python)

This folder also works on its own. For the whole project, see the README one level up.

Ranks resumes against a job, checks claims for supporting evidence, and finds hidden talent.
Needs Python 3.10 or newer.

## Run it
```
cd nlp-service
python -m venv venv
venv\Scripts\activate          # Windows
source venv/bin/activate       # Mac or Linux
pip install -r requirements.txt
python demo.py                 # rank the samples (add --show-names to turn blind mode off)
uvicorn app.main:app --port 8000
```
Then open http://localhost:8000/docs to upload resumes in the browser.
To test your own, put PDF or DOCX files in `samples/` and edit `samples/job.txt`.

## Tests
```
pip install -r requirements-dev.txt
pytest
```

## Scoring
| Best proof of a skill | Points |
|---|---|
| Work experience | 100 |
| Project | 75 |
| Course, certificate or education | 55 |
| Only listed | 40 |
| Not mentioned | 0 |

Weights: must-have 3, nice-to-have 1, years of relevant experience 2 (only if the job asks for years).
Score = sum(points x weight) / sum(weights). The API returns points and weights, so the browser can re-rank instantly.

## Files
- `app/extract.py` reads files and splits sections
- `app/claims.py` claim verification
- `app/scoring.py` job parsing, experience and score
- `app/talent.py` hidden talent finder
- `app/blind.py` hides personal details
- `app/summary.py` writes one plain sentence about each person
- `data/make_data.py` skill list and skill relationships: edit, then run it

## Limits
- Matches only skills in the skill list, plus the exact name of any other skill a recruiter types in.
- English resumes only. Scanned images are reported as unreadable.
- Unusual layouts, especially two-column PDFs, can be read in the wrong order.
- Blind mode reduces bias but cannot remove it. Check it on real layouts before relying on it.
- The service has no login. Only the Node.js backend should be able to reach it.
