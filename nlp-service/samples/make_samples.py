"""Creates fictional resumes. Needs: pip install reportlab"""
import pathlib
from docx import Document
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer
R = {
"asha_verma.pdf": """Asha Verma
asha.verma@example.com | +91 90000 00001 | Pune
# Summary
Expert in Python with strong knowledge of Django.
# Skills
Python, Django, PostgreSQL, REST APIs, Docker, Git
# Work Experience
Backend Developer, Bluepeak Software | Jan 2022 - Present
* Built REST APIs in Python and Django for an order management system used by 40 internal teams across four regional warehouses.
* Designed PostgreSQL tables and tuned slow queries.
* Packaged services with Docker for release.
# Education
B.Tech Computer Science, Riverdale Institute of Technology, 2021""",
"rohan_mehta.docx": """Rohan Mehta
rohan.mehta@example.com | +91 90000 00002
# Summary
Expert in Python, advanced knowledge of machine learning and AWS. Expert in Django.
# Skills
Python, Django, Machine Learning, AWS, SQL, Docker, REST API
# Work Experience
IT Support Executive, Northway Services | Mar 2023 - Present
* Resolved user tickets and maintained office laptops.
# Certifications
Machine Learning Foundations, online course, 2024
# Education
BCA, Lakeview College, 2022""",
"neha_iyer.pdf": """Neha Iyer
neha.iyer@example.com | +91 90000 00003
# Summary
Java developer with strong problem solving skills. Eager to learn Python.
# Skills
Java, Data Structures, Problem Solving
# Work Experience
Software Developer, Graniteworks | Jun 2022 - Present
* Developed billing modules in Java and reduced invoice errors.
# Projects
Route planner using graph data structures and shortest path search.
# Education
B.E. Information Technology, Hillside University, 2022""",
"kabir_singh.docx": """Kabir Singh
kabir.singh@example.com | +91 90000 00004
# Skills
Python (Intermediate), Flask, MySQL, REST API, HTML, CSS
# Projects
Library management website built with Flask and MySQL.
Expense tracker with a REST API written in Python.
# Education
B.Sc Computer Science, Greenfield College, 2026""",
"meera_nair.pdf": """Meera Nair
meera.nair@example.com | +91 90000 00005
# Summary
Creative graphic designer. She has led brand work for retail clients.
# Skills
Branding, Illustration, Typography, HTML
# Work Experience
Graphic Designer, Papertrail Studio | 2019 - 2024
* Designed packaging and campaign artwork.
# Education
Bachelor of Design, Coastal School of Design, 2019""",
}
here = pathlib.Path(__file__).parent
def main():
    st = getSampleStyleSheet()
    for fn, text in R.items():
        if fn.endswith("pdf"):
            flow = []
            for i, l in enumerate(text.splitlines()):
                l = l.replace("&", "&amp;")
                flow.append(Paragraph(l.replace("* ", "• ").removeprefix("# "), st["Title" if i == 0 else "Heading2" if l[0] == "#" else "Normal"]))
                flow.append(Spacer(1, 3))
            SimpleDocTemplate(str(here/fn)).build(flow)
        else:
            d = Document()
            for i, l in enumerate(text.splitlines()):
                if i == 0: d.add_heading(l, 0)
                elif l[0] == "#": d.add_heading(l[2:], 2)
                elif l[0] == "*": d.add_paragraph(l[2:], style="List Bullet")
                else: d.add_paragraph(l)
            d.save(here/fn)
if __name__ == "__main__": main()
