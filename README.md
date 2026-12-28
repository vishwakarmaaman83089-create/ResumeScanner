# Smart Resume Screener

A resume screener for recruiters where every score has proof. It ranks resumes against a job, checks claims for
supporting evidence, and finds people with transferable skills.

| Folder | What it is |
|---|---|
| `nlp-service/` | Python service that reads and scores resumes |
| `backend/` | Node.js server: login, jobs, uploads, results |
| `database/` | MySQL tables |
| `frontend/` | Website pages: HTML, CSS and JavaScript |

## What you need
Python 3.10+, Node.js 22+ and MySQL 8. MySQL must be running.

## First-time setup

**1. Python service**
```
cd nlp-service
python -m venv venv
venv\Scripts\activate          (Windows)
source venv/bin/activate       (Mac or Linux)
pip install -r requirements.txt
```

**2. Node.js server**, in a second terminal
```
cd backend
npm install
copy .env.example .env         (Windows)
cp .env.example .env           (Mac or Linux)
```
If you already used an earlier version, keep your `.env` and run `npm install` and `npm run setup-db` again. Your data stays.

Open `backend/.env` and enter your MySQL user name and password. Then create the tables:
```
npm run setup-db
```

## Every time you run it
Keep both terminals open.
```
Terminal 1, in nlp-service with venv active:   uvicorn app.main:app --port 8000
Terminal 2, in backend:                        npm start
```

Then open **http://localhost:3000**, create an account and add a job. To try it with made-up people, paste the text of
`nlp-service/samples/job.txt` as the job description and upload the five resumes in `nlp-service/samples/`.

## Check that it works
With both running, you can also open a third terminal in `backend`:
```
npm run demo
```
It creates a demo account and a job, uploads the five sample resumes and prints the ranking. The scores should be 94, 42, 35, 12 and 0.

To run the tests, keep the Python service on and use `npm test`. They use a separate database, `resume_screener_test`,
so your MySQL user must be allowed to create databases.

## Website pages
| Page | What it does |
|---|---|
| `login.html` | Sign in or create an account |
| `index.html` | All jobs with progress |
| `job.html` | Create or edit a job |
| `upload.html` | Upload resumes and see problems |
| `ranking.html` | Ranking, smart search, "Why this rank?", priorities, compare, shortlist |
| `candidate.html` | Claim verification beside the resume |
| `talent.html` | Hidden talent and skill map |
| `report.html` | One-page report with PDF download |

Colours and spacing are in `frontend/css/style.css`. The search and ranking rules are in `frontend/js/scoring.js`.
To add skills, edit `nlp-service/data/make_data.py` and run it. It updates the Python service and the website together.

Smart search understands skills, years, "and"/"or" and the kind of proof. It does not understand free-form wishes or "not".

## Putting it online
The `Dockerfile` runs the website and the Python service together, on any host that supports Docker, such as Render.
Set `DB_HOST`, `DB_USER` and `DB_PASSWORD` there. The tables are created on the first start. It uses https cookies and
database port 4000 (TiDB Cloud); set `DB_PORT=3306` for ordinary MySQL. The Python service stays private inside the container.

## API
Everything except sign up and login needs a signed-in recruiter, who can reach only their own jobs.
Results hide personal details unless you add `?blind=0`.

| Request | What it does |
|---|---|
| `POST /api/auth/signup`, `/login`, `/logout` | Account and sign-in |
| `GET /api/auth/me` | Who is signed in |
| `POST /api/jobs/parse` | Finds skills in a job description |
| `GET, POST /api/jobs` | Lists jobs, creates a job |
| `GET, PUT, DELETE /api/jobs/:id` | One job. Changing its skills scores every resume again |
| `POST /api/jobs/:id/resumes` | Uploads resumes in the form field `files` |
| `GET /api/jobs/:id/resumes` | Reading progress. Shows file names, which may contain a person's name |
| `GET /api/jobs/:id/ranking` | Ranked candidates with proof |
| `GET /api/jobs/:id/hidden-talent` | People with transferable skills |
| `GET /api/candidates/:id/report.pdf` | The report as a PDF |
| `GET /api/candidates/:id/file?blind=0` | The original resume |
| `GET, DELETE /api/candidates/:id` | One candidate with their resume |
| `PUT /api/candidates/:id/shortlist` | Send `{"shortlisted": true}` or `false` |
| `POST /api/candidates/:id/retry` | Reads a failed resume again |

## Privacy
Resumes are personal data. Uploaded files are kept in `backend/uploads/`, which Git ignores along with `.env`, with a copy in the database.
Deleting a candidate or a job also deletes the files. Tell applicants how their resume is used, and use made-up resumes for demos.
