CREATE TABLE IF NOT EXISTS lab_variant_overrides (
 student_id uuid NOT NULL REFERENCES student_profiles(id) ON DELETE CASCADE,
 lab text NOT NULL CHECK (lab IN ('atwood','ball-collision','oberbeck','clement-desormes','electrostatics','capacitance')),
 revision integer NOT NULL CHECK(revision > 0), parameters jsonb NOT NULL,
 updated_by text NOT NULL, updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(student_id,lab)
);
CREATE TABLE IF NOT EXISTS lab_variant_changes (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), student_id uuid NOT NULL REFERENCES student_profiles(id) ON DELETE CASCADE,
 lab text NOT NULL, revision integer NOT NULL, previous_parameters jsonb NOT NULL, parameters jsonb NOT NULL,
 reason text NOT NULL, changed_by text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(student_id,lab,revision)
);
