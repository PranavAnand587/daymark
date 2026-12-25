import {
  boolean,
  check,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { applicationStatuses, blockStatuses, blockTypes, type WeekTemplate } from "../lib/blocks";

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
};

export const projectStatusEnum = pgEnum("project_status", ["active", "on_hold", "completed", "archived"]);
export const taskStatusEnum = pgEnum("task_status", ["inbox", "next", "in_progress", "waiting", "done", "cancelled"]);
export const priorityEnum = pgEnum("priority", ["none", "low", "medium", "high", "urgent"]);
export const timeBlockStatusEnum = pgEnum("time_block_status", ["planned", "completed", "cancelled"]);
export const googleConnectionStatusEnum = pgEnum("google_connection_status", ["connected", "needs_reauth"]);
export const calendarViewEnum = pgEnum("calendar_view", ["day", "week", "month", "list"]);
export const themeEnum = pgEnum("theme", ["system", "light", "dark"]);
export const timeFormatEnum = pgEnum("time_format", ["12h", "24h"]);
export const blockTypeEnum = pgEnum("block_type", blockTypes);
export const blockStatusEnum = pgEnum("block_status", blockStatuses);
export const applicationStatusEnum = pgEnum("application_status", applicationStatuses);

export const projects = pgTable("projects", {
  id: uuid("id").primaryKey().defaultRandom(),
  ownerEmail: text("owner_email").notNull(),
  name: text("name").notNull(),
  description: text("description"),
  color: text("color").notNull(),
  status: projectStatusEnum("status").notNull().default("active"),
  startDate: date("start_date", { mode: "string" }),
  targetDate: date("target_date", { mode: "string" }),
  sortOrder: doublePrecision("sort_order").notNull().default(0),
  ...timestamps,
});

export const tasks = pgTable("tasks", {
  id: uuid("id").primaryKey().defaultRandom(),
  ownerEmail: text("owner_email").notNull(),
  projectId: uuid("project_id").references(() => projects.id, { onDelete: "set null" }),
  parentId: uuid("parent_id").references((): AnyPgColumn => tasks.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  description: text("description"),
  status: taskStatusEnum("status").notNull().default("inbox"),
  priority: priorityEnum("priority").notNull().default("none"),
  hardDeadline: date("hard_deadline", { mode: "string" }),
  softDeadline: date("soft_deadline", { mode: "string" }),
  estimatedMinutes: integer("estimated_minutes"),
  /** Repeat rule; completing the task creates the next occurrence. See src/lib/recurrence.ts. */
  recurrence: text("recurrence"),
  completedAt: timestamp("completed_at", { withTimezone: true, mode: "date" }),
  sortOrder: doublePrecision("sort_order").notNull().default(0),
  /** Set while the item sits in the parking lot: hidden from every task list until Sunday's review. */
  parkedAt: timestamp("parked_at", { withTimezone: true, mode: "date" }),
  /** The Sunday this parked item was last kept, so it isn't asked about twice on the same day. */
  parkedKeptOn: date("parked_kept_on", { mode: "string" }),
  idempotencyKey: uuid("idempotency_key").unique(),
  ...timestamps,
}, (table) => [
  check("tasks_estimated_minutes_positive", sql`${table.estimatedMinutes} is null or ${table.estimatedMinutes} > 0`),
  check("tasks_recurrence_rule", sql`${table.recurrence} is null or ${table.recurrence} in ('daily', 'weekdays', 'weekly', 'monthly', 'yearly')`),
  index("tasks_owner_email_idx").on(table.ownerEmail),
  index("tasks_parent_id_idx").on(table.parentId),
  index("tasks_project_id_idx").on(table.projectId),
  index("tasks_status_idx").on(table.status),
  index("tasks_hard_deadline_idx").on(table.hardDeadline),
  index("tasks_soft_deadline_idx").on(table.softDeadline),
]);

export const tags = pgTable("tags", {
  id: uuid("id").primaryKey().defaultRandom(),
  ownerEmail: text("owner_email").notNull(),
  name: text("name").notNull(),
  color: text("color").notNull(),
  ...timestamps,
}, (table) => [uniqueIndex("tags_owner_name_lower_unique").on(table.ownerEmail, sql`lower(${table.name})`)]);

export const taskTags = pgTable("task_tags", {
  taskId: uuid("task_id").notNull().references(() => tasks.id, { onDelete: "cascade" }),
  tagId: uuid("tag_id").notNull().references(() => tags.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
}, (table) => [primaryKey({ columns: [table.taskId, table.tagId] })]);

export const notes = pgTable("notes", {
  id: uuid("id").primaryKey().defaultRandom(),
  ownerEmail: text("owner_email").notNull(),
  projectId: uuid("project_id").references(() => projects.id, { onDelete: "cascade" }),
  taskId: uuid("task_id").references(() => tasks.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  content: text("content").notNull().default(""),
  idempotencyKey: uuid("idempotency_key").unique(),
  ...timestamps,
}, (table) => [check("notes_one_parent", sql`not (${table.projectId} is not null and ${table.taskId} is not null)`)]);

export const timeBlocks = pgTable("time_blocks", {
  id: uuid("id").primaryKey().defaultRandom(),
  ownerEmail: text("owner_email").notNull(),
  taskId: uuid("task_id").references(() => tasks.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  startAt: timestamp("start_at", { withTimezone: true, mode: "date" }).notNull(),
  endAt: timestamp("end_at", { withTimezone: true, mode: "date" }).notNull(),
  status: timeBlockStatusEnum("status").notNull().default("planned"),
  googleEventId: text("google_event_id"),
  idempotencyKey: uuid("idempotency_key").unique(),
  ...timestamps,
}, (table) => [
  check("time_blocks_positive_duration", sql`${table.endAt} > ${table.startAt}`),
  index("time_blocks_owner_start_idx").on(table.ownerEmail, table.startAt),
  index("time_blocks_start_at_idx").on(table.startAt),
]);

export const settings = pgTable("settings", {
  ownerEmail: text("owner_email").primaryKey(),
  timezone: text("timezone").notNull().default("Asia/Kolkata"),
  defaultDurationMinutes: integer("default_duration_minutes").notNull().default(60),
  weekStart: smallint("week_start").notNull().default(1),
  defaultCalendarView: calendarViewEnum("default_calendar_view").notNull().default("week"),
  theme: themeEnum("theme").notNull().default("system"),
  timeFormat: timeFormatEnum("time_format").notNull().default("12h"),
  selectedCalendarIds: text("selected_calendar_ids").array().notNull().default(sql`'{}'::text[]`),
  sidebarCollapsed: boolean("sidebar_collapsed").notNull().default(false),
  /** Send the morning summary email (needs RESEND_API_KEY on the server). */
  morningEmail: boolean("morning_email").notNull().default(false),
  /** Null means the built-in template in src/lib/blocks.ts. */
  weekTemplate: jsonb("week_template").$type<WeekTemplate>(),
  ...timestamps,
});

export const googleConnection = pgTable("google_connection", {
  ownerEmail: text("owner_email").primaryKey(),
  googleAccountEmail: text("google_account_email").notNull(),
  encryptedRefreshToken: text("encrypted_refresh_token").notNull(),
  scope: text("scope").notNull(),
  status: googleConnectionStatusEnum("status").notNull().default("connected"),
  lastEventFetchAt: timestamp("last_event_fetch_at", { withTimezone: true, mode: "date" }),
  ...timestamps,
});

/** One row per day that has been opened. Its primary key is what makes creating a day twice impossible. */
export const days = pgTable("days", {
  ownerEmail: text("owner_email").notNull(),
  date: date("date", { mode: "string" }).notNull(),
  dayOff: boolean("day_off").notNull().default(false),
  badDay: boolean("bad_day").notNull().default(false),
  ...timestamps,
}, (table) => [primaryKey({ columns: [table.ownerEmail, table.date] })]);

/** One attempt at a problem. redo_on is set only on the attempt that still has to come back. */
export const leetcodeAttempts = pgTable("leetcode_attempts", {
  id: uuid("id").primaryKey().defaultRandom(),
  ownerEmail: text("owner_email").notNull(),
  problem: text("problem").notNull(),
  link: text("link"),
  pattern: text("pattern"),
  solvedAlone: boolean("solved_alone").notNull(),
  date: date("date", { mode: "string" }).notNull(),
  redoOn: date("redo_on", { mode: "string" }),
  idempotencyKey: uuid("idempotency_key").unique(),
  ...timestamps,
}, (table) => [index("leetcode_attempts_owner_date_idx").on(table.ownerEmail, table.date)]);

/** A planned chunk of a day. Calendar events live in time_blocks; these have an order and a timer, not a start time. */
export const dayBlocks = pgTable("day_blocks", {
  id: uuid("id").primaryKey().defaultRandom(),
  ownerEmail: text("owner_email").notNull(),
  date: date("date", { mode: "string" }).notNull(),
  sortOrder: integer("sort_order").notNull(),
  type: blockTypeEnum("type").notNull(),
  label: text("label").notNull().default(""),
  plannedMinutes: integer("planned_minutes").notNull(),
  nextAction: text("next_action").notNull().default(""),
  taskId: uuid("task_id").references(() => tasks.id, { onDelete: "set null" }),
  redoId: uuid("redo_id").references(() => leetcodeAttempts.id, { onDelete: "set null" }),
  /** A paused block is "planned" with accumulated time. */
  status: blockStatusEnum("status").notNull().default("planned"),
  startedAt: timestamp("started_at", { withTimezone: true, mode: "date" }),
  finishedAt: timestamp("finished_at", { withTimezone: true, mode: "date" }),
  runningSince: timestamp("running_since", { withTimezone: true, mode: "date" }),
  accumulatedSeconds: integer("accumulated_seconds").notNull().default(0),
  actualMinutes: integer("actual_minutes"),
  notifiedAt: timestamp("notified_at", { withTimezone: true, mode: "date" }),
  proof: text("proof"),
  skipReason: text("skip_reason"),
  /** One of the two short blocks a bad day adds. */
  badDay: boolean("bad_day").notNull().default(false),
  idempotencyKey: uuid("idempotency_key").unique(),
  ...timestamps,
}, (table) => [
  check("day_blocks_planned_minutes", sql`${table.plannedMinutes} between 1 and 720`),
  check("day_blocks_done_has_proof", sql`${table.status} <> 'done' or length(trim(coalesce(${table.proof}, ''))) > 0`),
  check("day_blocks_running_since", sql`(${table.status} = 'running') = (${table.runningSince} is not null)`),
  uniqueIndex("day_blocks_one_running").on(table.ownerEmail).where(sql`${table.status} = 'running'`),
  index("day_blocks_owner_date_idx").on(table.ownerEmail, table.date),
]);

/** What to do next time a block of this type (and label) appears. */
export const nextActions = pgTable("next_actions", {
  ownerEmail: text("owner_email").notNull(),
  type: blockTypeEnum("type").notNull(),
  label: text("label").notNull().default(""),
  text: text("text").notNull(),
  ...timestamps,
}, (table) => [primaryKey({ columns: [table.ownerEmail, table.type, table.label] })]);

export const weekReviews = pgTable("week_reviews", {
  ownerEmail: text("owner_email").notNull(),
  /** Monday of the week. */
  weekStart: date("week_start", { mode: "string" }).notNull(),
  gotInTheWay: text("got_in_the_way").notNull().default(""),
  ...timestamps,
}, (table) => [primaryKey({ columns: [table.ownerEmail, table.weekStart] })]);

export const jobApplications = pgTable("job_applications", {
  id: uuid("id").primaryKey().defaultRandom(),
  ownerEmail: text("owner_email").notNull(),
  company: text("company").notNull(),
  role: text("role").notNull().default(""),
  link: text("link"),
  status: applicationStatusEnum("status").notNull().default("to_apply"),
  appliedDate: date("applied_date", { mode: "string" }),
  nextAction: text("next_action").notNull().default(""),
  nextActionDate: date("next_action_date", { mode: "string" }),
  contact: text("contact").notNull().default(""),
  notes: text("notes").notNull().default(""),
  idempotencyKey: uuid("idempotency_key").unique(),
  ...timestamps,
}, (table) => [index("job_applications_owner_idx").on(table.ownerEmail)]);
