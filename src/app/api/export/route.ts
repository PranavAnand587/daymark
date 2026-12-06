import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { googleConnection, notes, projects, settings, tags, taskTags, tasks, timeBlocks } from "@/db/schema";
import { requireOwner } from "@/lib/auth";

export async function GET() {
  const owner = await requireOwner();
  if (owner.response) return owner.response;
  try {
    const [projectRows, taskRows, noteRows, blockRows, tagRows, assignmentRows, settingRows, connections] = await Promise.all([
      db.select().from(projects).where(eq(projects.ownerEmail, owner.email)),
      db.select().from(tasks).where(eq(tasks.ownerEmail, owner.email)),
      db.select().from(notes).where(eq(notes.ownerEmail, owner.email)),
      db.select().from(timeBlocks).where(eq(timeBlocks.ownerEmail, owner.email)),
      db.select().from(tags).where(eq(tags.ownerEmail, owner.email)),
      db.select({ taskId: taskTags.taskId, tagId: taskTags.tagId, createdAt: taskTags.createdAt }).from(taskTags).innerJoin(tasks, eq(taskTags.taskId, tasks.id)).where(eq(tasks.ownerEmail, owner.email)),
      db.select().from(settings).where(eq(settings.ownerEmail, owner.email)),
      db.select({ googleAccountEmail: googleConnection.googleAccountEmail, scope: googleConnection.scope, status: googleConnection.status, lastEventFetchAt: googleConnection.lastEventFetchAt, createdAt: googleConnection.createdAt, updatedAt: googleConnection.updatedAt }).from(googleConnection).where(eq(googleConnection.ownerEmail, owner.email)),
    ]);
    const payload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      projects: projectRows,
      tasks: taskRows,
      notes: noteRows,
      timeBlocks: blockRows,
      tags: tagRows,
      taskTags: assignmentRows,
      settings: settingRows,
      googleConnection: connections,
    };
    return new NextResponse(JSON.stringify(payload, null, 2), {
      headers: {
        "content-type": "application/json; charset=utf-8",
        "content-disposition": `attachment; filename="daymark-backup-${new Date().toISOString().slice(0, 10)}.json"`,
        "cache-control": "no-store",
      },
    });
  } catch {
    return NextResponse.json({ error: "Could not export Daymark data." }, { status: 500 });
  }
}
