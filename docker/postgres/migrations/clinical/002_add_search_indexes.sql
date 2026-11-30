ALTER TABLE clinical.doctors
ADD COLUMN IF NOT EXISTS search_vector TSVECTOR GENERATED ALWAYS AS (
    setweight (
        to_tsvector (
            'english',
            coalesce(specialty, '')
        ),
        'A'
    ) || setweight (
        to_tsvector (
            'english',
            coalesce(first_name, '') || ' ' || coalesce(last_name, '')
        ),
        'A'
    ) || setweight (
        to_tsvector ('english', coalesce(bio, '')),
        'C'
    )
) STORED;

CREATE INDEX IF NOT EXISTS idx_doctors_search_vector ON clinical.doctors USING GIN (search_vector);

CREATE INDEX IF NOT EXISTS idx_doctors_specialty_trgm ON clinical.doctors USING GIN (specialty gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_doctors_name_trgm ON clinical.doctors USING GIN (
    (
        first_name || ' ' || last_name
    ) gin_trgm_ops
);

CREATE INDEX IF NOT EXISTS idx_doctors_languages ON clinical.doctors USING GIN (languages);

CREATE INDEX IF NOT EXISTS idx_doctors_active_directory ON clinical.doctors (rating DESC, id DESC) INCLUDE (
    first_name,
    last_name,
    specialty,
    consultation_fee,
    languages,
    review_count
)
WHERE
    is_active = TRUE
    AND is_verified = TRUE;