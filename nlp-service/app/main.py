from typing import Literal, Optional
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from pydantic import BaseModel, Field, ValidationError
from .pipeline import analyze_batch
from .scoring import parse_job

app = FastAPI(title="Smart Resume Screener: analysis service")
MAX_FILES, MAX_BYTES = 50, 5 * 1024 * 1024

class Requirement(BaseModel):
    skill: str = Field(min_length=1, max_length=80)
    type: Literal["must", "nice"] = "must"
    weight: Optional[float] = Field(default=None, ge=0, le=10)

class Job(BaseModel):
    requirements: list[Requirement] = Field(min_length=1)
    min_years: int = Field(default=0, ge=0, le=50)

class JobText(BaseModel):
    text: str = Field(min_length=1, max_length=20000)

@app.get("/health")
def health():
    return {"status": "ok"}

@app.post("/parse-job")
def parse(body: JobText):
    """Turn a pasted job description into requirements the recruiter can edit."""
    return parse_job(body.text)

@app.post("/analyze")
def analyze(files: list[UploadFile] = File(...), job: str = Form(..., description="Output of /parse-job, as JSON"), blind: bool = Form(True)):
    try:
        parsed = Job.model_validate_json(job)
    except ValidationError as e:
        raise HTTPException(422, "Invalid job: " + "; ".join(x["msg"] for x in e.errors()))
    if len(files) > MAX_FILES:
        raise HTTPException(413, f"Upload at most {MAX_FILES} resumes at a time.")
    batch = []
    for f in files:
        data = f.file.read(MAX_BYTES + 1)
        if len(data) > MAX_BYTES:
            raise HTTPException(413, "Each resume must be 5 MB or smaller.")
        batch.append((f.filename or "resume", data))
    return analyze_batch(batch, parsed.model_dump(), blind)
