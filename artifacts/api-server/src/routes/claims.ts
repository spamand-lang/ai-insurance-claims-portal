import { Router } from "express";
import { eq } from "drizzle-orm";
import { db } from "@workspace/db";
import { damageClaimsTable, eventLogsTable } from "@workspace/db";
import { UpdateDamageClaimParams, UpdateDamageClaimBody } from "@workspace/api-zod";
import { trackEvent, anonymizeUserId } from "../lib/posthog";

const router = Router();

// PATCH /damage-claims/:id
router.patch("/damage-claims/:id", async (req, res) => {
  const idParsed = UpdateDamageClaimParams.safeParse({ id: parseInt(req.params.id) });
  const bodyParsed = UpdateDamageClaimBody.safeParse(req.body);
  if (!idParsed.success || !bodyParsed.success) {
    res.status(400).json({ error: "Invalid request" });
    return;
  }

  const claimId = idParsed.data.id;
  const { accepted, editReason, baseCostMin, baseCostMax, claimName, category, actorType } = bodyParsed.data;

  const costEdited = baseCostMin !== undefined || baseCostMax !== undefined;
  if (costEdited && (!editReason || editReason.trim() === "")) {
    res.status(400).json({ error: "editReason is required when modifying cost values" });
    return;
  }

  const existing = await db
    .select()
    .from(damageClaimsTable)
    .where(eq(damageClaimsTable.id, claimId))
    .limit(1);

  if (existing.length === 0) {
    res.status(404).json({ error: "Claim not found" });
    return;
  }

  const claim = existing[0];

  // Parse and update edit history
  let editHistory: Array<{
    timestamp: string;
    actorType: string;
    reason: string;
    oldBaseCostMin?: number | null;
    oldBaseCostMax?: number | null;
    newBaseCostMin?: number | null;
    newBaseCostMax?: number | null;
    accepted?: boolean | null;
  }> = [];

  try {
    editHistory = JSON.parse(claim.editHistory ?? "[]");
  } catch {
    editHistory = [];
  }

  const historyEntry: typeof editHistory[0] = {
    timestamp: new Date().toISOString(),
    actorType,
    reason: editReason ?? (accepted !== undefined ? (accepted ? "Accepted" : "Rejected") : "Updated"),
  };

  if (baseCostMin !== undefined || baseCostMax !== undefined) {
    historyEntry.oldBaseCostMin = claim.baseCostMin;
    historyEntry.oldBaseCostMax = claim.baseCostMax;
    historyEntry.newBaseCostMin = baseCostMin ?? claim.baseCostMin;
    historyEntry.newBaseCostMax = baseCostMax ?? claim.baseCostMax;
  }

  if (accepted !== undefined) {
    historyEntry.accepted = accepted;
  }

  editHistory.unshift(historyEntry);

  // Recompute VAT if cost was updated
  let vatCostMin = claim.vatCostMin;
  let vatCostMax = claim.vatCostMax;
  const newBaseCostMin = baseCostMin !== undefined && baseCostMin !== null ? baseCostMin : claim.baseCostMin;
  const newBaseCostMax = baseCostMax !== undefined && baseCostMax !== null ? baseCostMax : claim.baseCostMax;

  if (baseCostMin !== undefined || baseCostMax !== undefined) {
    const VAT = 1.15;
    vatCostMin = newBaseCostMin !== null ? parseFloat((newBaseCostMin * VAT).toFixed(2)) : null;
    vatCostMax = newBaseCostMax !== null ? parseFloat((newBaseCostMax * VAT).toFixed(2)) : null;
  }

  const [updated] = await db
    .update(damageClaimsTable)
    .set({
      accepted: accepted !== undefined ? accepted : claim.accepted,
      editReason: editReason ?? claim.editReason,
      baseCostMin: newBaseCostMin,
      baseCostMax: newBaseCostMax,
      vatCostMin,
      vatCostMax,
      claimName: claimName ?? claim.claimName,
      category: category !== undefined ? category : claim.category,
      manuallyEdited: baseCostMin !== undefined || baseCostMax !== undefined || accepted !== undefined || claimName !== undefined,
      editHistory: JSON.stringify(editHistory),
      updatedAt: new Date(),
    })
    .where(eq(damageClaimsTable.id, claimId))
    .returning();

  const userId = anonymizeUserId(actorType);
  const eventType = accepted === true
    ? "claim_accepted"
    : accepted === false
      ? "claim_rejected"
      : "claim_edited";

  await db.insert(eventLogsTable).values({
    accidentId: claim.accidentId,
    actorType,
    eventType,
    metadata: JSON.stringify({
      claimId,
      claimName: claim.claimName,
      accepted,
      editReason: editReason ?? null,
      oldBaseCostMin: claim.baseCostMin,
      oldBaseCostMax: claim.baseCostMax,
      newBaseCostMin,
      newBaseCostMax,
    }),
    anonymizedUserId: userId,
  });

  trackEvent(actorType, eventType, {
    claimId,
    claimName: claim.claimName,
    accepted,
    costChanged: baseCostMin !== undefined || baseCostMax !== undefined,
    oldBaseCostMin: claim.baseCostMin,
    oldBaseCostMax: claim.baseCostMax,
    newBaseCostMin,
    newBaseCostMax,
  });

  res.json(updated);
});

export default router;
