import { Router } from "express";
import multer from "multer";
import { join, extname } from "path";
import { existsSync, mkdirSync, readFileSync } from "fs";
import { eq, desc } from "drizzle-orm";
import { db } from "@workspace/db";
import {
  accidentsTable,
  policyHoldersTable,
  damageClaimsTable,
  uploadedImagesTable,
  eventLogsTable,
} from "@workspace/db";
import {
  CreateAccidentBody,
  AssessAccidentBody,
  AssessAccidentParams,
  EscalateAccidentBody,
  EscalateAccidentParams,
  ApproveAccidentParams,
  ApproveAccidentBody,
  RejectAccidentParams,
  RejectAccidentBody,
  GetAccidentParams,
  UploadAccidentImageParams,
} from "@workspace/api-zod";
import { trackEvent, anonymizeUserId } from "../lib/posthog";
import { runDamageAssessment, enrichClaimsWithCosts, validateImageWithAI, ImageInput } from "../lib/ai-assessment";
import { logger } from "../lib/logger";

const router = Router();

// Ensure uploads directory exists
const uploadsDir = join(process.cwd(), "../../public/uploads");
if (!existsSync(uploadsDir)) {
  mkdirSync(uploadsDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: uploadsDir,
  filename: (_req, file, cb) => {
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, `${uniqueSuffix}${extname(file.originalname)}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype === "image/jpeg" || file.mimetype === "image/png") {
      cb(null, true);
    } else {
      cb(new Error("Only JPG and PNG files are allowed"));
    }
  },
});

async function getAccidentWithRelations(accidentId: number) {
  const accidents = await db
    .select()
    .from(accidentsTable)
    .where(eq(accidentsTable.id, accidentId))
    .limit(1);

  if (accidents.length === 0) return null;
  const accident = accidents[0];

  const [ph] = await db
    .select()
    .from(policyHoldersTable)
    .where(eq(policyHoldersTable.id, accident.policyHolderId))
    .limit(1);

  const claims = await db
    .select()
    .from(damageClaimsTable)
    .where(eq(damageClaimsTable.accidentId, accidentId))
    .orderBy(desc(damageClaimsTable.confidence));

  const images = await db
    .select()
    .from(uploadedImagesTable)
    .where(eq(uploadedImagesTable.accidentId, accidentId));

  const events = await db
    .select()
    .from(eventLogsTable)
    .where(eq(eventLogsTable.accidentId, accidentId))
    .orderBy(desc(eventLogsTable.createdAt));

  return {
    ...accident,
    policyHolder: ph,
    damageClaims: claims,
    uploadedImages: images,
    events,
  };
}

function generateMockPolicyHolder(name?: string, policyNumber?: string) {
  const names = [
    "Ahmed Al-Mutairi", "Nora Al-Shehri", "Faisal Al-Dossari", "Reem Al-Harbi",
    "Omar Al-Qahtani", "Lina Al-Anbari", "Saad Al-Malki", "Hana Al-Rashid",
  ];
  const picked = name ?? names[Math.floor(Math.random() * names.length)];
  const pNum = policyNumber ?? `POL-${Date.now().toString().slice(-8)}`;
  return {
    name: picked,
    policyNumber: pNum,
    claimsHistoryCount: Math.floor(Math.random() * 6),
    fraudRiskScore: Math.floor(Math.random() * 80),
    loyaltyYears: Math.floor(Math.random() * 15) + 1,
  };
}

// GET /accidents
router.get("/accidents", async (_req, res) => {
  const accidents = await db
    .select()
    .from(accidentsTable)
    .orderBy(desc(accidentsTable.createdAt));

  // Fetch all policy holders and build a lookup map
  const allPh = await db.select().from(policyHoldersTable);
  const phMap: Record<number, typeof allPh[0]> = {};
  for (const ph of allPh) phMap[ph.id] = ph;

  const result = accidents.map((a) => ({
    ...a,
    policyHolder: phMap[a.policyHolderId] ?? null,
  }));

  res.json(result);
});

// POST /accidents
router.post("/accidents", async (req, res) => {
  const parsed = CreateAccidentBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request body" });
    return;
  }
  const { description, najmReference, policyHolderName, policyHolderNumber } = parsed.data;

  const mockPh = generateMockPolicyHolder(policyHolderName ?? undefined, policyHolderNumber ?? undefined);
  const [ph] = await db.insert(policyHoldersTable).values(mockPh).returning();

  const [accident] = await db
    .insert(accidentsTable)
    .values({
      description,
      najmReference,
      policyHolderId: ph.id,
      fraudRiskScore: mockPh.fraudRiskScore,
    })
    .returning();

  const agentId = anonymizeUserId("AGENT");
  await db.insert(eventLogsTable).values({
    accidentId: accident.id,
    actorType: "AGENT",
    eventType: "accident_created",
    metadata: JSON.stringify({ najmReference }),
    anonymizedUserId: agentId,
  });

  trackEvent("AGENT", "accident_created", { accidentId: accident.id, najmReference });

  res.status(201).json({ ...accident, policyHolder: ph });
});

// GET /accidents/:id
router.get("/accidents/:id", async (req, res) => {
  const parsed = GetAccidentParams.safeParse({ id: parseInt(req.params.id) });
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }

  const detail = await getAccidentWithRelations(parsed.data.id);
  if (!detail) {
    res.status(404).json({ error: "Not found" });
    return;
  }

  res.json(detail);
});

// POST /accidents/:id/images
router.post("/accidents/:id/images", upload.single("image"), async (req, res) => {
  const parsed = UploadAccidentImageParams.safeParse({ id: parseInt(String(req.params.id)) });
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }

  const accidentId = parsed.data.id;

  // Check accident exists
  const accidents = await db
    .select()
    .from(accidentsTable)
    .where(eq(accidentsTable.id, accidentId))
    .limit(1);
  if (accidents.length === 0) {
    res.status(404).json({ error: "Accident not found" });
    return;
  }

  // Check max images
  const existingImages = await db
    .select()
    .from(uploadedImagesTable)
    .where(eq(uploadedImagesTable.accidentId, accidentId));
  if (existingImages.length >= 3) {
    res.status(400).json({ error: "Maximum 3 images allowed per accident" });
    return;
  }

  if (!req.file) {
    res.status(400).json({ error: "No image file provided" });
    return;
  }

  const imageUrl = `/api/uploads/${req.file.filename}`;
  const [image] = await db
    .insert(uploadedImagesTable)
    .values({
      accidentId,
      imageUrl,
      validationStatus: "PENDING",
    })
    .returning();

  // Async validation with AI
  (async () => {
    try {
      const fileBuffer = readFileSync(req.file!.path);
      const base64 = fileBuffer.toString("base64");
      const mimeType = req.file!.mimetype;
      const validation = await validateImageWithAI(base64, mimeType);

      await db
        .update(uploadedImagesTable)
        .set({
          validationStatus: validation.valid ? "VALID" : "INVALID",
          validationMessage: validation.message,
        })
        .where(eq(uploadedImagesTable.id, image.id));

      const agentId = anonymizeUserId("AGENT");
      await db.insert(eventLogsTable).values({
        accidentId,
        actorType: "AGENT",
        eventType: "image_uploaded",
        metadata: JSON.stringify({
          imageId: image.id,
          validationStatus: validation.valid ? "VALID" : "INVALID",
        }),
        anonymizedUserId: agentId,
      });

      trackEvent("AGENT", "image_uploaded", {
        accidentId,
        validationStatus: validation.valid ? "VALID" : "INVALID",
      });
    } catch (err) {
      logger.warn({ err }, "Failed to validate image with AI — marking INVALID for safety");
      await db
        .update(uploadedImagesTable)
        .set({
          validationStatus: "INVALID",
          validationMessage: "Validation service unavailable — please re-upload the image.",
        })
        .where(eq(uploadedImagesTable.id, image.id));
    }
  })();

  res.status(201).json(image);
});

// POST /accidents/:id/assess
router.post("/accidents/:id/assess", async (req, res) => {
  const idParsed = AssessAccidentParams.safeParse({ id: parseInt(req.params.id) });
  const bodyParsed = AssessAccidentBody.safeParse(req.body);
  if (!idParsed.success || !bodyParsed.success) {
    res.status(400).json({ error: "Invalid request" });
    return;
  }

  const accidentId = idParsed.data.id;
  const actorType = bodyParsed.data.actorType;

  const accidents = await db
    .select()
    .from(accidentsTable)
    .where(eq(accidentsTable.id, accidentId))
    .limit(1);
  if (accidents.length === 0) {
    res.status(404).json({ error: "Accident not found" });
    return;
  }

  const accident = accidents[0];
  const images = await db
    .select()
    .from(uploadedImagesTable)
    .where(eq(uploadedImagesTable.accidentId, accidentId));

  if (images.length === 0) {
    res.status(400).json({ error: "No images uploaded for this accident" });
    return;
  }

  // Block assessment while any image is still pending validation
  const pendingImages = images.filter((img) => img.validationStatus === "PENDING");
  if (pendingImages.length > 0) {
    res.status(409).json({
      error: "Image validation still in progress. Please wait a moment and try again.",
      pendingCount: pendingImages.length,
    });
    return;
  }

  // Read valid images from disk and pass as base64 — more reliable than public URLs
  const validImages = images.filter((img) => img.validationStatus === "VALID");

  if (validImages.length === 0) {
    res.status(400).json({ error: "No valid images available for assessment. All uploaded images failed validation." });
    return;
  }

  const imageInputs: ImageInput[] = [];
  for (const img of validImages) {
    try {
      // imageUrl is like /api/uploads/filename.jpg — derive actual disk path
      const filename = img.imageUrl.replace(/^\/api\/uploads\//, "");
      const filePath = join(uploadsDir, filename);
      const fileBuffer = readFileSync(filePath);
      const base64 = fileBuffer.toString("base64");
      const ext = filename.split(".").pop()?.toLowerCase();
      const mimeType = ext === "png" ? "image/png" : "image/jpeg";
      imageInputs.push({ base64, mimeType });
    } catch (err) {
      logger.warn({ err, imageUrl: img.imageUrl }, "Could not read image file for assessment — skipping");
    }
  }

  if (imageInputs.length === 0) {
    res.status(400).json({ error: "Could not read any valid image files for assessment." });
    return;
  }

  try {
    // Process each image individually so each claim can be linked back to its source image
    type TaggedClaim = Awaited<ReturnType<typeof enrichClaimsWithCosts>>[number] & { imageId: number };
    const allTaggedClaims: TaggedClaim[] = [];
    const summaryParts: string[] = [];
    const technicalParts: string[] = [];

    for (let i = 0; i < validImages.length; i++) {
      const img = validImages[i];
      const input = imageInputs[i];
      logger.info({ imageId: img.id, index: i }, "Running per-image assessment");
      const assessment = await runDamageAssessment([input], accident.description);
      const enriched = await enrichClaimsWithCosts(assessment.claims);
      for (const c of enriched) {
        allTaggedClaims.push({ ...c, imageId: img.id });
      }
      if (assessment.overall_summary) summaryParts.push(assessment.overall_summary);
      if (assessment.technical_report) technicalParts.push(assessment.technical_report);
    }

    const combinedSummary = summaryParts.join("\n\n") || null;
    const combinedTechnical = technicalParts.join("\n\n") || null;

    // Delete existing claims
    await db.delete(damageClaimsTable).where(eq(damageClaimsTable.accidentId, accidentId));

    // Insert new claims — each linked to the image it was detected from
    if (allTaggedClaims.length > 0) {
      await db.insert(damageClaimsTable).values(
        allTaggedClaims.map((c) => ({
          accidentId,
          uploadedImageId: c.imageId,
          claimName: c.claim_name,
          category: c.category,
          confidence: c.confidence,
          severity: c.severity,
          technicalSummary: c.technical_summary,
          technicalAnalysis: c.technical_analysis,
          recallPercentage: c.recall_percentage,
          overlayX: c.overlay.x,
          overlayY: c.overlay.y,
          overlayWidth: c.overlay.width,
          overlayHeight: c.overlay.height,
          overlayShape: c.overlay.shape,
          baseCostMin: c.baseCostMin,
          baseCostMax: c.baseCostMax,
          vatCostMin: c.vatCostMin,
          vatCostMax: c.vatCostMax,
          accepted: null,
          manuallyEdited: false,
          editHistory: "[]",
        })),
      );
    }

    // Update accident with combined AI summaries from all images
    await db
      .update(accidentsTable)
      .set({
        aiSummary: combinedSummary,
        aiTechnicalReport: combinedTechnical,
        updatedAt: new Date(),
      })
      .where(eq(accidentsTable.id, accidentId));

    const userId = anonymizeUserId(actorType);
    await db.insert(eventLogsTable).values({
      accidentId,
      actorType,
      eventType: "ai_assessment_completed",
      metadata: JSON.stringify({ claimsCount: allTaggedClaims.length }),
      anonymizedUserId: userId,
    });

    trackEvent(actorType, "ai_assessment_completed", {
      accidentId,
      claimsCount: allTaggedClaims.length,
    });

    const detail = await getAccidentWithRelations(accidentId);
    res.json(detail);
  } catch (err) {
    logger.error({ err }, "AI assessment failed");
    res.status(500).json({ error: "AI assessment failed" });
  }
});

// POST /accidents/:id/escalate
router.post("/accidents/:id/escalate", async (req, res) => {
  const idParsed = EscalateAccidentParams.safeParse({ id: parseInt(req.params.id) });
  const bodyParsed = EscalateAccidentBody.safeParse(req.body);
  if (!idParsed.success || !bodyParsed.success) {
    res.status(400).json({ error: "Invalid request" });
    return;
  }

  const accidentId = idParsed.data.id;
  const actorType = bodyParsed.data.actorType;

  // State machine: only WIP accidents may be escalated
  const existing = await db.select().from(accidentsTable).where(eq(accidentsTable.id, accidentId)).limit(1);
  if (existing.length === 0) {
    res.status(404).json({ error: "Accident not found" });
    return;
  }
  if (existing[0].status !== "WIP") {
    res.status(409).json({ error: `Cannot escalate an accident with status '${existing[0].status}'. Only WIP accidents may be escalated.` });
    return;
  }

  const [accident] = await db
    .update(accidentsTable)
    .set({ status: "ESCALATED", updatedAt: new Date() })
    .where(eq(accidentsTable.id, accidentId))
    .returning();

  if (!accident) {
    res.status(404).json({ error: "Accident not found" });
    return;
  }

  const userId = anonymizeUserId(actorType);
  await db.insert(eventLogsTable).values({
    accidentId,
    actorType,
    eventType: "accident_escalated",
    metadata: JSON.stringify({ status: "ESCALATED" }),
    anonymizedUserId: userId,
  });

  trackEvent(actorType, "accident_escalated", { accidentId });

  const ph = await db.select().from(policyHoldersTable).where(eq(policyHoldersTable.id, accident.policyHolderId)).limit(1);
  res.json({ ...accident, policyHolder: ph[0] });
});

// POST /accidents/:id/approve
router.post("/accidents/:id/approve", async (req, res) => {
  const idParsed = ApproveAccidentParams.safeParse({ id: parseInt(req.params.id) });
  const bodyParsed = ApproveAccidentBody.safeParse(req.body);
  if (!idParsed.success || !bodyParsed.success) {
    res.status(400).json({ error: "Invalid request" });
    return;
  }

  const accidentId = idParsed.data.id;
  const reason = bodyParsed.data.reason;

  // State machine: only ESCALATED accidents may be approved
  const existing = await db.select().from(accidentsTable).where(eq(accidentsTable.id, accidentId)).limit(1);
  if (existing.length === 0) {
    res.status(404).json({ error: "Accident not found" });
    return;
  }
  if (existing[0].status !== "ESCALATED") {
    res.status(409).json({ error: `Cannot approve an accident with status '${existing[0].status}'. Only ESCALATED accidents may be approved.` });
    return;
  }

  const [accident] = await db
    .update(accidentsTable)
    .set({ status: "APPROVED", updatedAt: new Date() })
    .where(eq(accidentsTable.id, accidentId))
    .returning();

  if (!accident) {
    res.status(404).json({ error: "Accident not found" });
    return;
  }

  const adjId = anonymizeUserId("ADJUSTER");
  await db.insert(eventLogsTable).values({
    accidentId,
    actorType: "ADJUSTER",
    eventType: "accident_approved",
    metadata: JSON.stringify({ reason: reason ?? null }),
    anonymizedUserId: adjId,
  });

  trackEvent("ADJUSTER", "accident_approved", { accidentId, hasReason: !!reason });

  const ph = await db.select().from(policyHoldersTable).where(eq(policyHoldersTable.id, accident.policyHolderId)).limit(1);
  res.json({ ...accident, policyHolder: ph[0] });
});

// POST /accidents/:id/reject
router.post("/accidents/:id/reject", async (req, res) => {
  const idParsed = RejectAccidentParams.safeParse({ id: parseInt(req.params.id) });
  const bodyParsed = RejectAccidentBody.safeParse(req.body);
  if (!idParsed.success || !bodyParsed.success) {
    res.status(400).json({ error: "Invalid request" });
    return;
  }

  const accidentId = idParsed.data.id;
  const reason = bodyParsed.data.reason;

  // State machine: only ESCALATED accidents may be rejected
  const existing = await db.select().from(accidentsTable).where(eq(accidentsTable.id, accidentId)).limit(1);
  if (existing.length === 0) {
    res.status(404).json({ error: "Accident not found" });
    return;
  }
  if (existing[0].status !== "ESCALATED") {
    res.status(409).json({ error: `Cannot reject an accident with status '${existing[0].status}'. Only ESCALATED accidents may be rejected.` });
    return;
  }

  const [accident] = await db
    .update(accidentsTable)
    .set({ status: "REJECTED", updatedAt: new Date() })
    .where(eq(accidentsTable.id, accidentId))
    .returning();

  if (!accident) {
    res.status(404).json({ error: "Accident not found" });
    return;
  }

  const adjId = anonymizeUserId("ADJUSTER");
  await db.insert(eventLogsTable).values({
    accidentId,
    actorType: "ADJUSTER",
    eventType: "accident_rejected",
    metadata: JSON.stringify({ reason: reason ?? null }),
    anonymizedUserId: adjId,
  });

  trackEvent("ADJUSTER", "accident_rejected", { accidentId, hasReason: !!reason });

  const ph = await db.select().from(policyHoldersTable).where(eq(policyHoldersTable.id, accident.policyHolderId)).limit(1);
  res.json({ ...accident, policyHolder: ph[0] });
});

export default router;
