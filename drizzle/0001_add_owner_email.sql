ALTER TABLE "google_connection" ADD COLUMN "owner_email" text;--> statement-breakpoint
ALTER TABLE "notes" ADD COLUMN "owner_email" text;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "owner_email" text;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "owner_email" text;--> statement-breakpoint
ALTER TABLE "tags" ADD COLUMN "owner_email" text;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "owner_email" text;--> statement-breakpoint
ALTER TABLE "time_blocks" ADD COLUMN "owner_email" text;--> statement-breakpoint
-- Backfill: before multi-user, all data belonged to the one signed-in owner, whose Google account is the single google_connection row.
UPDATE "google_connection" SET "owner_email" = lower("google_account_email") WHERE "owner_email" IS NULL;--> statement-breakpoint
UPDATE "projects" SET "owner_email" = (SELECT "owner_email" FROM "google_connection" WHERE "id" = 1) WHERE "owner_email" IS NULL;--> statement-breakpoint
UPDATE "tasks" SET "owner_email" = (SELECT "owner_email" FROM "google_connection" WHERE "id" = 1) WHERE "owner_email" IS NULL;--> statement-breakpoint
UPDATE "tags" SET "owner_email" = (SELECT "owner_email" FROM "google_connection" WHERE "id" = 1) WHERE "owner_email" IS NULL;--> statement-breakpoint
UPDATE "notes" SET "owner_email" = (SELECT "owner_email" FROM "google_connection" WHERE "id" = 1) WHERE "owner_email" IS NULL;--> statement-breakpoint
UPDATE "time_blocks" SET "owner_email" = (SELECT "owner_email" FROM "google_connection" WHERE "id" = 1) WHERE "owner_email" IS NULL;--> statement-breakpoint
UPDATE "settings" SET "owner_email" = (SELECT "owner_email" FROM "google_connection" WHERE "id" = 1) WHERE "owner_email" IS NULL;--> statement-breakpoint
-- A fresh install may have an unowned default settings row and no Google row; drop it so the next migration's NOT NULL holds.
DELETE FROM "settings" WHERE "owner_email" IS NULL;
