DROP INDEX "tags_name_lower_unique";--> statement-breakpoint
ALTER TABLE "google_connection" DROP COLUMN "id";--> statement-breakpoint
ALTER TABLE "settings" DROP COLUMN "id";--> statement-breakpoint
ALTER TABLE "google_connection" ADD PRIMARY KEY ("owner_email");--> statement-breakpoint
ALTER TABLE "google_connection" ALTER COLUMN "owner_email" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "notes" ALTER COLUMN "owner_email" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "projects" ALTER COLUMN "owner_email" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD PRIMARY KEY ("owner_email");--> statement-breakpoint
ALTER TABLE "settings" ALTER COLUMN "owner_email" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "tags" ALTER COLUMN "owner_email" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "tasks" ALTER COLUMN "owner_email" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "time_blocks" ALTER COLUMN "owner_email" SET NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "tags_owner_name_lower_unique" ON "tags" USING btree ("owner_email",lower("name"));--> statement-breakpoint
CREATE INDEX "tasks_owner_email_idx" ON "tasks" USING btree ("owner_email");--> statement-breakpoint
CREATE INDEX "time_blocks_owner_start_idx" ON "time_blocks" USING btree ("owner_email","start_at");
