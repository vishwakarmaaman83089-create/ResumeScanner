"""Edit the tables below, then run `python data/make_data.py` to rebuild the JSON files."""
import json, pathlib
# name: (category, [aliases], [skills that using this one also proves])
S = {
 "Python":("programming",["python3"],[]), "Java":("programming",["core java","java 8","java 11","java 17"],[]),
 "JavaScript":("programming",["java script","es6"],[]), "TypeScript":("programming",[],["JavaScript"]),
 "C++":("programming",["cpp"],[]), "C#":("programming",["c sharp"],[]), "PHP":("programming",[],[]),
 "Go":("programming",["golang"],[]), "Kotlin":("programming",[],[]), "Ruby":("programming",[],[]),
 "Data Structures":("fundamentals",["data structure","dsa","data structures and algorithms"],[]),
 "OOP":("fundamentals",["object oriented programming","object-oriented programming","object oriented design"],[]),
 "Problem Solving":("soft",["problem-solving"],[]),
 "Django":("web framework",["django rest framework"],["Python"]), "Flask":("web framework",[],["Python"]),
 "FastAPI":("web framework",["fast api"],["Python"]), "Spring Boot":("web framework",["springboot","spring mvc","spring framework"],["Java"]),
 "Node.js":("web framework",["nodejs","node js"],["JavaScript"]), "Express.js":("web framework",["expressjs"],["Node.js","JavaScript"]),
 "Laravel":("web framework",[],["PHP"]), "ASP.NET":("web framework",[".net core","asp.net core"],["C#"]),
 "Ruby on Rails":("web framework",["rails"],["Ruby"]),
 "React":("frontend",["reactjs","react.js"],["JavaScript"]), "Angular":("frontend",["angularjs"],["JavaScript"]),
 "Vue.js":("frontend",["vue","vuejs"],["JavaScript"]), "HTML":("frontend",["html5"],[]), "CSS":("frontend",["css3"],[]),
 "SQL":("database",[],[]), "MySQL":("database",["my sql"],["SQL"]), "PostgreSQL":("database",["postgres"],["SQL"]),
 "Oracle Database":("database",["oracle db","pl/sql"],["SQL"]), "SQL Server":("database",["mssql","t-sql"],["SQL"]),
 "MongoDB":("database",["mongo"],[]), "Redis":("database",[],[]),
 "REST API":("backend",["rest apis","restful api","restful apis","rest services","restful services"],[]),
 "Microservices":("backend",["microservice"],[]),
 "AWS":("cloud",["amazon web services"],[]), "Azure":("cloud",["microsoft azure"],[]), "Google Cloud":("cloud",["gcp","google cloud platform"],[]),
 "Docker":("devops",[],[]), "Kubernetes":("devops",["k8s"],[]), "CI/CD":("devops",["ci cd","jenkins","github actions"],[]),
 "Linux":("devops",[],[]), "Git":("devops",["github","gitlab"],[]),
 "Machine Learning":("machine learning",["scikit-learn","sklearn"],[]), "Deep Learning":("machine learning",["neural networks"],["Machine Learning"]),
 "TensorFlow":("machine learning",[],["Deep Learning","Machine Learning"]), "PyTorch":("machine learning",[],["Deep Learning","Machine Learning"]),
 "NLP":("machine learning",["natural language processing"],["Machine Learning"]),
 "Pandas":("data",[],["Python"]), "NumPy":("data",[],["Python"]), "Statistics":("data",["statistical analysis"],[]),
 "Power BI":("data",["powerbi"],[]), "Tableau":("data",[],[]), "Excel":("data",["ms excel","microsoft excel"],[]),
}
# (candidate has, job wants, how transferable 0-1)
R = [
 ("Java","Python",.7),("C++","Python",.65),("C#","Python",.7),("JavaScript","Python",.65),("Ruby","Python",.75),("PHP","Python",.6),("Go","Python",.65),("Kotlin","Python",.65),
 ("Python","Java",.6),("C#","Java",.85),("Kotlin","Java",.9),("C++","Java",.7),("JavaScript","Java",.5),
 ("Java","C#",.85),("C++","C#",.7),("Java","Kotlin",.85),("Java","Go",.6),("C++","Go",.65),("Python","Go",.6),
 ("Python","JavaScript",.6),("Java","JavaScript",.6),("JavaScript","TypeScript",.9),("C#","TypeScript",.65),("Java","TypeScript",.6),
 ("Data Structures","Python",.4),("Data Structures","Java",.4),("Data Structures","JavaScript",.4),("OOP","Python",.4),("OOP","Java",.45),
 ("Flask","Django",.85),("FastAPI","Django",.8),("Ruby on Rails","Django",.75),("Laravel","Django",.7),("Spring Boot","Django",.65),("Express.js","Django",.6),("Node.js","Django",.55),
 ("Django","Flask",.9),("FastAPI","Flask",.9),("Django","FastAPI",.8),("Flask","FastAPI",.85),
 ("ASP.NET","Spring Boot",.75),("Django","Spring Boot",.6),("Django","Node.js",.6),("Spring Boot","Node.js",.6),("Express.js","Node.js",.95),("Node.js","Express.js",.85),
 ("Vue.js","React",.8),("Angular","React",.75),("React","Vue.js",.8),("Angular","Vue.js",.75),("React","Angular",.7),("Vue.js","Angular",.7),("JavaScript","React",.6),
 ("PostgreSQL","MySQL",.9),("MySQL","PostgreSQL",.9),("Oracle Database","MySQL",.85),("SQL Server","MySQL",.85),("SQL","MySQL",.85),("SQL","PostgreSQL",.85),("MongoDB","SQL",.5),("MongoDB","MySQL",.5),("Pandas","SQL",.45),
 ("Azure","AWS",.8),("Google Cloud","AWS",.8),("AWS","Azure",.8),("AWS","Google Cloud",.8),("Google Cloud","Azure",.8),
 ("Docker","Kubernetes",.6),("Kubernetes","Docker",.9),
 ("Statistics","Machine Learning",.6),("Pandas","Machine Learning",.5),("Machine Learning","Deep Learning",.65),("PyTorch","TensorFlow",.85),("TensorFlow","PyTorch",.85),("Machine Learning","NLP",.65),
 ("Tableau","Power BI",.85),("Power BI","Tableau",.85),("Excel","Power BI",.55),
]
here = pathlib.Path(__file__).parent
for a,b,_ in R: assert a in S and b in S, (a,b)
(here/"skills.json").write_text(json.dumps({k:{"category":c,"aliases":a,"proves":p} for k,(c,a,p) in S.items()},indent=1))
(here/"relations.json").write_text(json.dumps([{"has":a,"wants":b,"strength":s} for a,b,s in R],indent=1))

# The website uses the same names to understand searches
web = here.parent.parent / "frontend" / "js"
if web.is_dir():
    names = {n.lower(): k for k, (c, aliases, _) in S.items() for n in (k, *aliases) if c != "soft"}
    (web/"skill-names.js").write_text("// Made by nlp-service/data/make_data.py. Do not edit by hand.\nexport const SKILL_NAMES = " + json.dumps(names, indent=1) + ";\n")
