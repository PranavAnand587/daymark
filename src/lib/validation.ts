import { z } from "zod";
import { DateTime } from "luxon";
import { projectPalette } from "@/lib/palette";
import { recurrenceRules } from "@/lib/recurrence";
import { addDays, applicationStatuses, blockTypes, isoWeekday, MAX_BLOCKS } from "@/lib/blocks";

const uuid = z.string().uuid();
const realDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => DateTime.fromISO(value, { zone: "utc" }).toISODate() === value, "Use a real calendar date.");
const isoDate = realDate.nullable();
const projectColors = projectPalette.map((entry) => entry.light) as [string, ...string[]];

export const taskCreateSchema = z.object({
  title: z.string().trim().min(1).max(500),
  description: z.string().max(20_000).nullable().optional(),
  projectId: uuid.nullable().optional(),
  parentId: uuid.nullable().optional(),
  status: z.enum(["inbox", "next", "in_progress", "waiting", "done", "cancelled"]).optional(),
  priority: z.enum(["none", "low", "medium", "high", "urgent"]).optional(),
  hardDeadline: isoDate.optional(),
  softDeadline: isoDate.optional(),
  estimatedMinutes: z.number().int().positive().max(100_000).nullable().optional(),
  recurrence: z.enum(recurrenceRules).nullable().optional(),
  idempotencyKey: uuid,
  tagIds: z.array(uuid).max(100).optional(),
});

const taskPatchFields = taskCreateSchema.omit({ idempotencyKey: true }).partial();
export const taskPatchSchema = taskPatchFields.extend({
  tagIds: z.array(uuid).max(100).optional(),
}).refine((value) => Object.keys(value).length > 0, "At least one field is required.");
export const taskPatchRequestSchema = taskPatchFields.extend({
  tagIds: z.array(uuid).max(100).optional(),
  moveSubtasksWithProject: z.boolean().optional(),
}).refine((value) => Object.keys(value).some((key) => key !== "moveSubtasksWithProject"), "At least one field is required.");
export const taskCompleteSchema = z.object({ completeSubtasks: z.boolean() });
export const taskReorderSchema = z.object({
  items: z.array(z.object({ id: uuid, sortOrder: z.number().finite(), parentId: uuid.nullable().optional() })).min(1).max(500),
});

export const projectCreateSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().max(20_000).nullable().optional(),
  color: z.enum(projectColors).optional(),
  status: z.enum(["active", "on_hold", "completed", "archived"]).optional(),
  startDate: isoDate.optional(),
  targetDate: isoDate.optional(),
  sortOrder: z.number().finite().optional(),
});

export const projectPatchSchema = projectCreateSchema.partial().refine((value) => Object.keys(value).length > 0, "At least one field is required.");
export const projectReorderSchema = z.object({ items: z.array(z.object({ id: uuid, sortOrder: z.number().finite() })).min(1).max(500) });

export const tagCreateSchema = z.object({
  name: z.string().trim().min(1).max(50),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
});
export const tagPatchSchema = tagCreateSchema.partial().refine((value) => Object.keys(value).length > 0, "At least one field is required.");

export const noteCreateSchema = z.object({
  title: z.string().trim().min(1).max(200),
  content: z.string().max(200_000).default(""),
  projectId: uuid.nullable().optional(),
  taskId: uuid.nullable().optional(),
  idempotencyKey: uuid,
}).refine((value) => !(value.projectId && value.taskId), "A note can belong to a project or a task, not both.");

export const notePatchSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  content: z.string().max(200_000).optional(),
}).refine((value) => Object.keys(value).length > 0, "At least one field is required.");

const isoTimestamp = z.string().datetime({ offset: true });
export const timeBlockCreateSchema = z.object({
  taskId: uuid.nullable().optional(),
  title: z.string().trim().min(1).max(500),
  startAt: isoTimestamp,
  endAt: isoTimestamp,
  idempotencyKey: uuid,
}).refine((value) => Date.parse(value.endAt) > Date.parse(value.startAt), "End time must be after start time.");
export const timeBlockPatchSchema = z.object({
  taskId: uuid.nullable().optional(),
  title: z.string().trim().min(1).max(500).optional(),
  startAt: isoTimestamp.optional(),
  endAt: isoTimestamp.optional(),
  status: z.enum(["planned", "completed", "cancelled"]).optional(),
}).refine((value) => Object.keys(value).length > 0, "At least one field is required.");
export const timeBlockListQuerySchema = z.object({
  start: isoTimestamp,
  end: isoTimestamp,
  taskId: uuid.optional(),
}).refine((value) => Date.parse(value.end) > Date.parse(value.start), "Range end must be after start.");
export const calendarEventsQuerySchema = z.object({ start: isoTimestamp, end: isoTimestamp })
  .refine((value) => Date.parse(value.end) > Date.parse(value.start), "Range end must be after start.");

const blockMinutes = z.number().int().min(1).max(720);
const templateDay = z.array(z.object({ type: z.enum(blockTypes), label: z.string().trim().max(60), minutes: blockMinutes })).max(MAX_BLOCKS);
const weekTemplateSchema = z.object({ 1: templateDay, 2: templateDay, 3: templateDay, 4: templateDay, 5: templateDay, 6: templateDay, 7: templateDay });

export const settingsPatchSchema = z.object({
  timezone: z.string().min(1).max(100),
  defaultDurationMinutes: z.number().int().min(5).max(720),
  weekStart: z.number().int().min(0).max(6),
  defaultCalendarView: z.enum(["day", "week", "month", "list"]),
  theme: z.enum(["system", "light", "dark"]),
  timeFormat: z.enum(["12h", "24h"]),
  selectedCalendarIds: z.array(z.string().min(1).max(255)).max(100),
  sidebarCollapsed: z.boolean(),
  morningEmail: z.boolean(),
  weekTemplate: weekTemplateSchema,
}).partial().refine((value) => Object.keys(value).length > 0, "At least one field is required.");

export const taskListQuerySchema = z.object({
  view: z.enum(["inbox", "today", "upcoming", "all"]).default("all"),
  projectId: uuid.optional(),
  status: z.enum(["inbox", "next", "in_progress", "waiting", "done", "cancelled"]).optional(),
  priority: z.enum(["none", "low", "medium", "high", "urgent"]).optional(),
  tagId: uuid.optional(),
  q: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  cursor: uuid.optional(),
});

export const uuidSchema = uuid;

const oneLine = (max: number) => z.string().trim().max(max).transform((value) => value.replace(/\s+/g, " "));
/** Accepts "acme.com/jobs/1" as typed; anything that isn't a web link is refused, so it is safe to render as one. */
const webLink = z.string().trim().max(2000).transform((value) => value && !/^[a-z][a-z\d+.-]*:/i.test(value) ? `https://${value}` : value)
  .refine((value) => !value || (/^https?:\/\//i.test(value) && URL.canParse(value)), "Use a web link that starts with http.").transform((value) => value || null);

const dayBlockFields = z.object({
  type: z.enum(blockTypes),
  label: oneLine(60),
  plannedMinutes: blockMinutes,
  nextAction: oneLine(300),
  taskId: uuid.nullable(),
});
export const dayBlockCreateSchema = dayBlockFields.extend({ idempotencyKey: uuid });
export const dayBlockPatchSchema = dayBlockFields.partial().refine((value) => Object.keys(value).length > 0, "At least one field is required.");
export const dayBlockReorderSchema = z.object({ ids: z.array(uuid).min(1).max(20) });
const stoppedAt = z.string().datetime({ offset: true }).transform((value) => new Date(value)).optional();
export const dayBlockActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("start") }),
  z.object({ action: z.literal("pause"), at: stoppedAt }),
  z.object({
    action: z.literal("finish"),
    proof: oneLine(500).refine((value) => value.length > 0, "Add one line of proof, or skip the block."),
    nextAction: oneLine(300),
    at: stoppedAt,
    minutes: z.number().int().min(1).max(1440).optional(),
    leetcode: z.object({ solvedAlone: z.boolean(), pattern: oneLine(60) }).optional(),
  }),
  z.object({ action: z.literal("skip"), reason: oneLine(40) }),
  z.object({ action: z.literal("restore") }),
  z.object({ action: z.literal("alert") }),
]);
export const todayActionSchema = z.object({ action: z.enum(["load_template", "bad_day", "undo_bad_day"]) });
export const daysOffSchema = z.object({ from: realDate, to: realDate, off: z.boolean() })
  .refine((value) => value.to >= value.from, "The last day is before the first.")
  .refine((value) => value.to <= addDays(value.from, 92), "Pick three months or less at a time.");

const monday = realDate.refine((value) => isoWeekday(value) === 1, "A week starts on a Monday.");
export const weekQuerySchema = monday;
export const weekReviewSchema = z.object({ weekStart: monday, gotInTheWay: z.string().max(5000) });

export const parkSchema = z.object({ text: oneLine(500).refine((value) => value.length > 0, "Type something to save."), idempotencyKey: uuid });
export const parkedActionSchema = z.object({ action: z.enum(["keep", "task"]) });

const applicationFields = z.object({
  company: oneLine(120).refine((value) => value.length > 0, "Add the company."),
  role: oneLine(120),
  link: webLink,
  status: z.enum(applicationStatuses),
  appliedDate: isoDate,
  nextAction: oneLine(300),
  nextActionDate: isoDate,
  contact: oneLine(200),
  notes: z.string().max(5000),
});
export const applicationCreateSchema = applicationFields.partial().required({ company: true }).extend({ idempotencyKey: uuid });
export const applicationPatchSchema = applicationFields.partial().refine((value) => Object.keys(value).length > 0, "At least one field is required.");

export const attemptCreateSchema = z.object({ problem: oneLine(500).refine((value) => value.length > 0, "Add the problem or its link."), pattern: oneLine(60), solvedAlone: z.boolean(), idempotencyKey: uuid });
