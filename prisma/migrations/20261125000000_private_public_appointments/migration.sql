CREATE TABLE appointments (
 id TEXT PRIMARY KEY, title VARCHAR(200) NOT NULL,
 "publicDescription" TEXT NOT NULL DEFAULT '', "internalNotes" TEXT NOT NULL DEFAULT '',
 "startsAt" TIMESTAMPTZ NOT NULL, "endsAt" TIMESTAMPTZ NOT NULL,
 "isPublic" BOOLEAN NOT NULL DEFAULT false, "shareToken" VARCHAR(64) NOT NULL UNIQUE,
 "cancelledAt" TIMESTAMPTZ, "customerId" TEXT REFERENCES customers(id) ON DELETE SET NULL,
 "jobId" TEXT REFERENCES jobs(id) ON DELETE SET NULL,
 "createdById" TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(), "updatedAt" TIMESTAMPTZ NOT NULL,
 CHECK ("endsAt" > "startsAt")
);
CREATE INDEX appointments_dates_idx ON appointments("startsAt","endsAt");
CREATE INDEX appointments_customer_idx ON appointments("customerId");
CREATE INDEX appointments_job_idx ON appointments("jobId");
