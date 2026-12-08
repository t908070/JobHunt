CREATE TYPE "public"."job_function" AS ENUM('software', 'data_ai', 'hardware', 'product', 'program', 'design', 'marketing', 'sales', 'customer', 'operations', 'finance', 'hr', 'legal', 'other');--> statement-breakpoint
CREATE TYPE "public"."seniority" AS ENUM('intern', 'entry', 'mid', 'senior', 'lead', 'manager', 'director');--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "job_function" "job_function" DEFAULT 'other' NOT NULL;--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "seniority" "seniority" DEFAULT 'mid' NOT NULL;--> statement-breakpoint
CREATE INDEX "jobs_function_idx" ON "jobs" USING btree ("job_function");--> statement-breakpoint
CREATE INDEX "jobs_seniority_idx" ON "jobs" USING btree ("seniority");