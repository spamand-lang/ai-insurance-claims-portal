import { Router } from "express";
import { desc, count, avg } from "drizzle-orm";
import { db, accidentsTable, damageClaimsTable, eventLogsTable } from "@workspace/db";

const router = Router();

// GET /dashboard/stats
router.get("/dashboard/stats", async (_req, res) => {
  const accidents = await db.select().from(accidentsTable);

  const totalAccidents = accidents.length;
  const wipCount = accidents.filter((a) => a.status === "WIP").length;
  const escalatedCount = accidents.filter((a) => a.status === "ESCALATED").length;
  const approvedCount = accidents.filter((a) => a.status === "APPROVED").length;
  const rejectedCount = accidents.filter((a) => a.status === "REJECTED").length;

  const allClaims = await db.select().from(damageClaimsTable);
  const totalClaimsAssessed = allClaims.length;

  const fraudScores = accidents
    .map((a) => a.fraudRiskScore)
    .filter((s): s is number => s !== null && s !== undefined);
  const avgFraudRiskScore =
    fraudScores.length > 0
      ? parseFloat((fraudScores.reduce((a, b) => a + b, 0) / fraudScores.length).toFixed(1))
      : 0;

  const recentEvents = await db
    .select()
    .from(eventLogsTable)
    .orderBy(desc(eventLogsTable.createdAt))
    .limit(10);

  res.json({
    totalAccidents,
    wipCount,
    escalatedCount,
    approvedCount,
    rejectedCount,
    totalClaimsAssessed,
    avgFraudRiskScore,
    recentEvents,
  });
});

export default router;
