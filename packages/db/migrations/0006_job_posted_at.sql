ALTER TABLE "jobs" ADD COLUMN "posted_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
CREATE INDEX "jobs_posted_at_idx" ON "jobs" USING btree ("posted_at");--> statement-breakpoint
-- Backfill: the earliest date any source gave, never later than when we first saw the job.
UPDATE "jobs" SET "posted_at" = LEAST(
  "first_seen_at",
  COALESCE((SELECT MIN(p."posted_at") FROM "job_postings" p WHERE p."job_id" = "jobs"."id"), "first_seen_at")
);
