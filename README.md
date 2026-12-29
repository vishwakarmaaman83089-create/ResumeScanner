<div align="center">

<img src="frontend/logo.svg" width="72" alt="">

# Smart Resume Screener

**Find the right people, with proof.**

A resume screener for recruiters that shows the exact resume line behind every score.

![Node.js](https://img.shields.io/badge/Node.js-22+-339933?logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)
![Python](https://img.shields.io/badge/Python-3.10+-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![MySQL](https://img.shields.io/badge/MySQL-8-4479A1?logo=mysql&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-ready-2496ED?logo=docker&logoColor=white)

### [▶ Try the live demo](https://vishwakarmaaman83089-create.github.io/ResumeScanner/demo/)

*The demo shows saved results for five made-up resumes, with no sign-in. Uploading and editing work only in the full app.*

<img src="docs/home.png" alt="Home page showing an open job with five resumes read and two hidden talents" width="850">

</div>

## The problem

Most resume screeners match keywords. Someone who only *lists* Python can score the same as someone who has *built* things with it, and a strong person with closely related skills never gets seen.

This one asks a better question: **what can this resume actually prove?**

## What makes it different

### 1. Claim verification
Each claimed skill is checked against the person's jobs, projects and courses. Click a claim to see its proof highlighted in the resume. When there is none, it says "Evidence not found" and suggests asking in the interview. It never calls anyone a liar.

<img src="docs/proof.png" alt="Claims on the left, with the matching resume line highlighted on the right" width="850">

### 2. Hidden talent finder
Finds people who scored low but have proven skills that transfer, such as Flask to Django. A skill map shows what matches, what carries over and what training they need.

<img src="docs/hidden-talent.png" alt="Skill map linking a candidate's proven skills to the skills the job needs" width="850">

### 3. A ranking you can question
Open "Why this rank?" to see what moved someone up or down, or change what matters most and watch the order update.

<img src="docs/ranking.png" alt="Ranking page with smart search, priorities and the best match" width="850">

**Also included:** smart search, blind screening that hides names, contact details, gender and college, side-by-side comparison, shortlists, dark mode and a one-page PDF report.

## How scoring works

| Best proof of a skill | Points |
|---|---|
| Used in a job | 100 |
| Used in a project | 75 |
| Course, certificate or education | 55 |
| Only listed | 40 |
| Not mentioned | 0 |

Must-have skills count three times as much as nice-to-have ones, and relevant years count when the job asks for them. The scoring uses clear, fixed rules, so the same resume always gets the same score.

## How it is built

```mermaid
flowchart LR
    A[Recruiter's browser<br/>HTML, CSS, JavaScript] --> B[Node.js server<br/>login, jobs, uploads]
    B --> C[Python service<br/>reads and scores resumes]
    B --> D[(MySQL<br/>jobs, scores, proof)]
```

| Folder | What it is |
|---|---|
| `frontend/` | Website pages |
| `backend/` | Node.js and Express server |
| `nlp-service/` | Python and FastAPI service |
| `database/` | MySQL tables |
| `docs/` | Screenshots and setup guide |

**Privacy and security:** passwords are stored as salted hashes, each recruiter sees only their own jobs, and the Python service is not open to the internet.

## Try it in two minutes

1. Open the [live demo](https://vishwakarmaaman83089-create.github.io/ResumeScanner/demo/) and choose **See ranking**.
2. Open **See proof** for any person, then look at **Hidden talent**.
3. The scores are **94, 42, 35, 12 and 0**, from the made-up resumes in [`samples`](nlp-service/samples).

To upload your own files, run the full app: see the [setup and API guide](docs/SETUP.md).

## Known limits

- It reads English resumes in PDF or Word. Scanned images cannot be read.
- It knows a set list of skills, plus the exact name of any other skill you type in.
- Blind screening reduces bias but cannot remove it. A person should always make the final decision.

## Next ideas

- Team notes on candidates
- Hindi version

---

Made by **Vedant Vishwakarma**, Full stack developer

