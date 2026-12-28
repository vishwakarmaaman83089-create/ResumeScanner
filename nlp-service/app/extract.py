"""Turn a PDF, DOCX or TXT resume into clean lines grouped by section."""
import io, re
import pdfplumber
from docx import Document

class ResumeError(Exception):
    pass

def read_text(filename: str, data: bytes) -> str:
    ext = filename.lower().rsplit(".", 1)[-1]
    if ext not in ("pdf", "docx", "txt"):
        raise ResumeError("Unsupported file type. Use PDF, DOCX or TXT.")
    try:
        if ext == "pdf":
            with pdfplumber.open(io.BytesIO(data)) as pdf:
                text = "\n".join(p.extract_text() or "" for p in pdf.pages)
        elif ext == "docx":
            doc = Document(io.BytesIO(data))
            out = []
            for block in doc.iter_inner_content():   # keeps tables in reading order
                if hasattr(block, "rows"):
                    for row in block.rows:
                        seen = []
                        for cell in row.cells:       # merged cells repeat
                            if cell._tc not in seen:
                                seen.append(cell._tc)
                                out.append(cell.text)
                else:
                    out.append(block.text)
            text = "\n".join(out)
        else:
            text = data.decode("utf-8", errors="replace")
    except Exception as e:
        raise ResumeError("The file could not be opened. It may be damaged or password protected.") from e
    text = re.sub(r"\(cid:\d+\)", "•", text)   # PDF bullets with no readable character
    if len(text.strip()) < 30:
        raise ResumeError("No readable text found. The file may be a scanned image.")
    return text

HEADINGS = {
    "experience": r"(work |professional |relevant )?experience|employment( history)?|work history|internships?",
    "projects": r"(key |personal |academic |selected )?projects?",
    "learning": r"certifications?|certificates|courses|training|education|academic background|qualifications?|education and certifications",
    "skills": r"(technical |key |core )?skills|technologies|core competencies|skills summary|technical expertise",
    "summary": r"(professional |career )?(summary|profile|objective)|about( me)?",
    "other": r"languages|hobbies|interests|achievements|awards|references|personal details|declaration",
}
BULLET = re.compile(r"^\s*(?:[•●▪◦‣*\uf0b7]|[-–—](?=\s))\s*")

def split_sections(text: str) -> dict:
    sections = {k: [] for k in ("header", *HEADINGS)}
    current, can_join = "header", False
    for raw in text.splitlines():
        line = re.sub(r"\s+", " ", raw).strip()
        if not line:
            can_join = False
            continue
        name, inline = line, ""
        m = re.match(r"^([A-Za-z &]{4,35}):\s*(.*)$", line)
        if m:
            name, inline = m.groups()
        key = name.strip(" :").lower().replace("&", "and")
        found = next((s for s, p in HEADINGS.items() if re.fullmatch(p, key)), None)
        if found:
            current, can_join = found, False
            if inline:
                sections[current].append(inline)
            continue
        bullet = bool(BULLET.match(line))
        line = BULLET.sub("", line)
        if not line:
            continue
        # Rejoin sentences the PDF wrapped onto a second line
        if can_join and current != "header" and not bullet and sections[current] and (line[0].islower() or sections[current][-1].endswith(",")):
            sections[current][-1] += " " + line
        else:
            sections[current].append(line)
        can_join = not sections[current][-1].endswith((".", ";"))
    return sections
