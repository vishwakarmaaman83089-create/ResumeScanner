"""Blind screening: hide personal details. This reduces bias; it cannot remove it completely."""
import re

EMAIL = re.compile(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+")
URL = re.compile(r"(?:https?://|www\.)\S+|\b(?:linkedin|github)\.com/\S+", re.I)
PHONE = re.compile(r"(?<![\w/])\+?\(?\d[\d\s().-]{8,}\d(?!\w)")
PERSONAL = re.compile(r"^\s*(gender|sex|date of birth|dob|age|marital status|nationality|religion|father'?s name|mother'?s name|address)\b.*", re.I)
COLLEGE = re.compile(r"\b(?:[A-Z][\w.&'-]*\s+)*(?:University|College|Institute|Polytechnic|School)(?:\s+(?:of|and|for|[A-Z][\w&'-]*))*|\b(?:IIT|NIT|IIIT|BITS)\b(?:[ -][A-Z][a-z]+)?")
PRONOUN = re.compile(r"\b(he|she|his|her|hers|him|himself|herself)\b", re.I)

def find_identity(sections, text):
    name = ""
    for line in sections["header"][:4]:
        line = re.sub(r"^name\s*:\s*", "", line, flags=re.I)
        line = re.split(r"\s*[|,•]\s*|\s+\S+@|\s+\+?\d", line)[0].strip()    # name and contact details on one line
        if re.fullmatch(r"[^\W\d_][^\W\d_.'-]*\.?(?: [^\W\d_][^\W\d_.'-]*\.?){1,3}", line) and not re.search(r"resume|curriculum|developer|engineer|analyst|manager", line, re.I):
            name = line
            break
    email, phone = EMAIL.search(text), PHONE.search(text)
    return {"name": name or None, "email": email[0] if email else None, "phone": phone[0].strip() if phone else None}

def redact(line, name=None):
    if PERSONAL.match(line):
        return "[personal detail hidden]"
    for p, label in ((EMAIL, "[email hidden]"), (URL, "[link hidden]"), (PHONE, "[phone hidden]"), (COLLEGE, "[institution hidden]"), (PRONOUN, "they")):
        line = p.sub(label, line)
    for part in [name, *(name or "").split()]:
        if part and len(part) > 2:
            line = re.sub(rf"\b{re.escape(part)}\b", "[name hidden]", line, flags=re.I)
    return line

def redact_tree(value, name):
    """Redact every resume line inside a result."""
    if isinstance(value, dict):
        return {k: redact(v, name) if k == "line" else redact_tree(v, name) for k, v in value.items()}
    if isinstance(value, list):
        return [redact_tree(v, name) for v in value]
    return value

def redact_sections(sections, name):
    # The header holds the name, contact details and address, so it is dropped entirely
    return {k: [redact(l, name) for l in v] for k, v in sections.items() if k not in ("header", "other")}
