-- Smart Resume Screener: MySQL 8 tables. Run with `npm run setup-db` in backend/.

CREATE TABLE IF NOT EXISTS users (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name          VARCHAR(100) NOT NULL,
  email         VARCHAR(254) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Only a hash of the sign-in token is stored, so a leaked table cannot be used to sign in
CREATE TABLE IF NOT EXISTS sessions (
  token_hash CHAR(64) PRIMARY KEY,
  user_id    INT UNSIGNED NOT NULL,
  expires_at DATETIME NOT NULL,
  INDEX (expires_at),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS jobs (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id     INT UNSIGNED NOT NULL,
  title       VARCHAR(150) NOT NULL,
  description TEXT NOT NULL,
  min_years   TINYINT UNSIGNED NOT NULL DEFAULT 0,
  revision    INT UNSIGNED NOT NULL DEFAULT 1,      -- goes up when the requirements change
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS job_skills (
  id       INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  job_id   INT UNSIGNED NOT NULL,
  skill    VARCHAR(80) NOT NULL,
  type     ENUM('must','nice') NOT NULL DEFAULT 'must',
  weight   DECIMAL(4,1) NOT NULL,
  position SMALLINT UNSIGNED NOT NULL,
  UNIQUE (job_id, skill),
  FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS candidates (
  id             INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  job_id         INT UNSIGNED NOT NULL,
  number         INT UNSIGNED NOT NULL,             -- "Candidate 3" in blind mode
  file_name      VARCHAR(255) NOT NULL,             -- the name the recruiter uploaded
  stored_name    VARCHAR(80)  NOT NULL,             -- a random name on disk
  file_hash      CHAR(64) NOT NULL,                 -- finds duplicate uploads
  status         ENUM('processing','ready','failed') NOT NULL DEFAULT 'processing',
  error          VARCHAR(255),
  full_name      VARCHAR(150),
  email          VARCHAR(254),
  phone          VARCHAR(50),
  score          TINYINT UNSIGNED,
  years          DECIMAL(4,1),
  relevant_years DECIMAL(4,1),
  years_points   TINYINT UNSIGNED,                  -- empty when the job sets no minimum
  summary        VARCHAR(500),
  skills         JSON,                              -- every skill found, for smart search
  resume         JSON,
  resume_blind   JSON,
  created_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (job_id, number),
  UNIQUE (job_id, file_hash),
  INDEX (status),
  FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE CASCADE
);

-- A copy of each uploaded file, because free hosting empties the uploads folder when it restarts
CREATE TABLE IF NOT EXISTS resume_files (
  candidate_id INT UNSIGNED PRIMARY KEY,
  data         MEDIUMBLOB NOT NULL,
  FOREIGN KEY (candidate_id) REFERENCES candidates(id) ON DELETE CASCADE
);

-- One row for each skill the job asks for
CREATE TABLE IF NOT EXISTS scores (
  id           INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  candidate_id INT UNSIGNED NOT NULL,
  skill        VARCHAR(80) NOT NULL,
  type         ENUM('must','nice') NOT NULL,
  weight       DECIMAL(4,1) NOT NULL,
  points       TINYINT UNSIGNED NOT NULL,
  status       VARCHAR(30) NOT NULL,
  position     SMALLINT UNSIGNED NOT NULL,
  FOREIGN KEY (candidate_id) REFERENCES candidates(id) ON DELETE CASCADE
);

-- One row for each skill the candidate claims
CREATE TABLE IF NOT EXISTS claims (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  candidate_id  INT UNSIGNED NOT NULL,
  skill         VARCHAR(80) NOT NULL,
  claim         VARCHAR(120) NOT NULL,
  status        VARCHAR(30) NOT NULL,
  message       VARCHAR(500) NOT NULL,
  position      SMALLINT UNSIGNED NOT NULL,
  FOREIGN KEY (candidate_id) REFERENCES candidates(id) ON DELETE CASCADE
);

-- The resume lines behind a score or a claim
CREATE TABLE IF NOT EXISTS evidence (
  id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  score_id   INT UNSIGNED,
  claim_id   INT UNSIGNED,
  section    ENUM('experience','projects','learning') NOT NULL,
  line       TEXT NOT NULL,
  line_blind TEXT NOT NULL,
  via        VARCHAR(80),                           -- "MySQL" when MySQL work proves SQL
  FOREIGN KEY (score_id) REFERENCES scores(id) ON DELETE CASCADE,
  FOREIGN KEY (claim_id) REFERENCES claims(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS talent_matches (
  candidate_id   INT UNSIGNED PRIMARY KEY,
  recommendation VARCHAR(1000) NOT NULL,
  details        JSON NOT NULL,                     -- transferable skills and gaps
  details_blind  JSON NOT NULL,
  FOREIGN KEY (candidate_id) REFERENCES candidates(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS shortlists (
  candidate_id INT UNSIGNED PRIMARY KEY,
  added_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (candidate_id) REFERENCES candidates(id) ON DELETE CASCADE
);
