CREATE TYPE "public"."application_status" AS ENUM('to_apply', 'applied', 'interview', 'offer', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."block_status" AS ENUM('planned', 'running', 'done', 'skipped');--> statement-breakpoint
CREATE TYPE "public"."block_type" AS ENUM('learning', 'leetcode', 'jobs', 'paid_work', 'project', 'other');--> statement-breakpoint
CREATE TABLE "day_blocks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_email" text NOT NULL,
	"date" date NOT NULL,
	"sort_order" integer NOT NULL,
	"type" "block_type" NOT NULL,
	"label" text DEFAULT '' NOT NULL,
	"planned_minutes" integer NOT NULL,
	"next_action" text DEFAULT '' NOT NULL,
	"task_id" uuid,
	"redo_id" uuid,
	"status" "block_status" DEFAULT 'planned' NOT NULL,
	"started_at" timestamp with time zone,
	"finished_at" timestamp with time zone,
	"running_since" timestamp with time zone,
	"accumulated_seconds" integer DEFAULT 0 NOT NULL,
	"actual_minutes" integer,
	"notified_at" timestamp with time zone,
	"proof" text,
	"skip_reason" text,
	"bad_day" boolean DEFAULT false NOT NULL,
	"idempotency_key" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "day_blocks_idempotency_key_unique" UNIQUE("idempotency_key"),
	CONSTRAINT "day_blocks_planned_minutes" CHECK ("day_blocks"."planned_minutes" between 1 and 720),
	CONSTRAINT "day_blocks_done_has_proof" CHECK ("day_blocks"."status" <> 'done' or length(trim(coalesce("day_blocks"."proof", ''))) > 0),
	CONSTRAINT "day_blocks_running_since" CHECK (("day_blocks"."status" = 'running') = ("day_blocks"."running_since" is not null))
);
--> statement-breakpoint
CREATE TABLE "days" (
	"owner_email" text NOT NULL,
	"date" date NOT NULL,
	"day_off" boolean DEFAULT false NOT NULL,
	"bad_day" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "days_owner_email_date_pk" PRIMARY KEY("owner_email","date")
);
--> statement-breakpoint
CREATE TABLE "job_applications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_email" text NOT NULL,
	"company" text NOT NULL,
	"role" text DEFAULT '' NOT NULL,
	"link" text,
	"status" "application_status" DEFAULT 'to_apply' NOT NULL,
	"applied_date" date,
	"next_action" text DEFAULT '' NOT NULL,
	"next_action_date" date,
	"contact" text DEFAULT '' NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"idempotency_key" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "job_applications_idempotency_key_unique" UNIQUE("idempotency_key")
);
--> statement-breakpoint
CREATE TABLE "leetcode_attempts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_email" text NOT NULL,
	"problem" text NOT NULL,
	"link" text,
	"pattern" text,
	"solved_alone" boolean NOT NULL,
	"date" date NOT NULL,
	"redo_on" date,
	"idempotency_key" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "leetcode_attempts_idempotency_key_unique" UNIQUE("idempotency_key")
);
--> statement-breakpoint
CREATE TABLE "next_actions" (
	"owner_email" text NOT NULL,
	"type" "block_type" NOT NULL,
	"label" text DEFAULT '' NOT NULL,
	"text" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "next_actions_owner_email_type_label_pk" PRIMARY KEY("owner_email","type","label")
);
--> statement-breakpoint
CREATE TABLE "week_reviews" (
	"owner_email" text NOT NULL,
	"week_start" date NOT NULL,
	"got_in_the_way" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "week_reviews_owner_email_week_start_pk" PRIMARY KEY("owner_email","week_start")
);
--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "week_template" jsonb;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "parked_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "parked_kept_on" date;--> statement-breakpoint
ALTER TABLE "day_blocks" ADD CONSTRAINT "day_blocks_task_id_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."tasks"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "day_blocks" ADD CONSTRAINT "day_blocks_redo_id_leetcode_attempts_id_fk" FOREIGN KEY ("redo_id") REFERENCES "public"."leetcode_attempts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "day_blocks_one_running" ON "day_blocks" USING btree ("owner_email") WHERE "day_blocks"."status" = 'running';--> statement-breakpoint
CREATE INDEX "day_blocks_owner_date_idx" ON "day_blocks" USING btree ("owner_email","date");--> statement-breakpoint
CREATE INDEX "job_applications_owner_idx" ON "job_applications" USING btree ("owner_email");--> statement-breakpoint
CREATE INDEX "leetcode_attempts_owner_date_idx" ON "leetcode_attempts" USING btree ("owner_email","date");