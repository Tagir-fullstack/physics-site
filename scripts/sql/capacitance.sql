CREATE TABLE IF NOT EXISTS capacitance_submissions (
  id uuid PRIMARY KEY,
  student_id uuid NOT NULL REFERENCES student_profiles(id) ON DELETE CASCADE,
  variant jsonb NOT NULL,
  notebook jsonb NOT NULL,
  grade jsonb NOT NULL,
  status varchar(16) NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted','accepted','revision')),
  comment text NOT NULL DEFAULT '',
  review_version integer NOT NULL DEFAULT 0,
  reviewed_by varchar(128),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS capacitance_student_created_idx ON capacitance_submissions(student_id,created_at DESC,id);
