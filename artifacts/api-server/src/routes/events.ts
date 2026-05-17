import { Router } from "express";
import { eq, desc } from "drizzle-orm";
import { db, eventLogsTable } from "@workspace/db";
import { ListEventsQueryParams } from "@workspace/api-zod";

const router = Router();

// GET /events
router.get("/events", async (req, res) => {
  const parsed = ListEventsQueryParams.safeParse({
    accidentId: req.query.accidentId ? parseInt(req.query.accidentId as string) : undefined,
  });

  if (!parsed.success) {
    res.status(400).json({ error: "Invalid query params" });
    return;
  }

  if (parsed.data.accidentId) {
    const events = await db
      .select()
      .from(eventLogsTable)
      .where(eq(eventLogsTable.accidentId, parsed.data.accidentId))
      .orderBy(desc(eventLogsTable.createdAt));
    res.json(events);
  } else {
    const events = await db
      .select()
      .from(eventLogsTable)
      .orderBy(desc(eventLogsTable.createdAt));
    res.json(events);
  }
});

export default router;
