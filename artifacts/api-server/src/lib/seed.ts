import { writeFileSync, existsSync, mkdirSync } from "fs";
import { join } from "path";
import { db } from "@workspace/db";
import {
  policyHoldersTable,
  accidentsTable,
  damageClaimsTable,
  eventLogsTable,
  uploadedImagesTable,
} from "@workspace/db";
import { logger } from "./logger";
import { anonymizeUserId } from "./posthog";

// Minimal valid 10×10 gray PNG — hard-coded so no external deps needed
const PLACEHOLDER_PNG_B64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAIAAAAmfgnkAAAAGXRFWHRTb2Z0d2FyZQBBZG9iZSBJbWFnZVJlYWR5ccllPAAAACBJREFUeNpi" +
  "YmBg+M+ABzAxkAdGNRMZjGoepBoABBgAC+ABgaQAAAAASUVORK5CYII=";

// Second placeholder (slightly different shade)
const PLACEHOLDER2_PNG_B64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAIAAAAmfgnkAAAAGXRFWHRTb2Z0d2FyZQBBZG9iZSBJbWFnZVJlYWR5ccllPAAAACBJREFUeNpi" +
  "YGD4z4AHMDGQBkY1ExmMah6kGgAEGAAL4AGBpAAAAA==";

function ensureUploadsDir(): string {
  const uploadsDir = join(process.cwd(), "../../public/uploads");
  if (!existsSync(uploadsDir)) {
    mkdirSync(uploadsDir, { recursive: true });
  }
  return uploadsDir;
}

function writePlaceholderImage(uploadsDir: string, filename: string, b64: string): string {
  const buf = Buffer.from(b64, "base64");
  const filePath = join(uploadsDir, filename);
  writeFileSync(filePath, buf);
  return `/api/uploads/${filename}`;
}

const MOCK_POLICY_HOLDERS = [
  {
    name: "Mohammed Al-Rashidi",
    policyNumber: "POL-2024-78341",
    claimsHistoryCount: 2,
    fraudRiskScore: 18,
    loyaltyYears: 7,
  },
  {
    name: "Fatima Al-Zahrani",
    policyNumber: "POL-2024-92103",
    claimsHistoryCount: 0,
    fraudRiskScore: 5,
    loyaltyYears: 12,
  },
  {
    name: "Khalid Al-Otaibi",
    policyNumber: "POL-2023-45201",
    claimsHistoryCount: 4,
    fraudRiskScore: 72,
    loyaltyYears: 3,
  },
  {
    name: "Sara Al-Ghamdi",
    policyNumber: "POL-2024-11892",
    claimsHistoryCount: 1,
    fraudRiskScore: 34,
    loyaltyYears: 5,
  },
];

const DEMO_ACCIDENTS = [
  {
    status: "ESCALATED" as const,
    description:
      "Vehicle rear-ended at a traffic signal on King Fahd Road. The impact caused visible damage to the rear bumper, tailgate, and one taillight. Driver reports no airbag deployment.",
    najmReference: "NAJM-2025-00041",
    fraudRiskScore: 18,
    aiSummary:
      "Rear-impact collision with moderate structural involvement. Three damage claims identified with high confidence. Estimated repair cost within policy limits.",
    aiTechnicalReport:
      "Analysis of submitted images confirms rear impact. Cracked rear bumper with sensor-zone involvement, tailgate alignment deviation of approximately 4mm, and left taillight housing fracture. No airbag deployment indicators visible. Repair classification: Moderate.",
    policyHolderIndex: 0,
    claims: [
      {
        claimName: "Cracked rear bumper",
        category: "Rear Bumper Damage",
        confidence: 94,
        severity: "Moderate",
        technicalSummary: "Plastic housing fracture with sensor proximity risk",
        technicalAnalysis:
          "Rear bumper exhibits full-width horizontal crack at 60% height. No sensor interface visible but proximity to PDC sensor zone warrants inspection.",
        recallPercentage: 87,
        overlayX: 95,
        overlayY: 310,
        overlayWidth: 380,
        overlayHeight: 90,
        overlayShape: "rectangle",
        baseCostMin: 1500,
        baseCostMax: 3500,
        vatCostMin: 1725,
        vatCostMax: 4025,
      },
      {
        claimName: "Tailgate alignment issue",
        category: "Rear Bumper Damage",
        confidence: 76,
        severity: "Severe",
        technicalSummary: "Frame alignment deviation detected",
        technicalAnalysis:
          "Tailgate shows 4mm misalignment on driver side hinge. Possible frame deformation requiring structural assessment before repair quote.",
        recallPercentage: 58,
        overlayX: 180,
        overlayY: 180,
        overlayWidth: 220,
        overlayHeight: 120,
        overlayShape: "rectangle",
        baseCostMin: 4000,
        baseCostMax: 12000,
        vatCostMin: 4600,
        vatCostMax: 13800,
      },
      {
        claimName: "Taillight replacement",
        category: "Headlights & Taillights",
        confidence: 91,
        severity: "Moderate",
        technicalSummary: "Left taillight housing cracked, lens intact",
        technicalAnalysis:
          "Left taillight housing shows impact fracture. LED assembly appears functional but housing seal is compromised. Full unit replacement recommended.",
        recallPercentage: 86,
        overlayX: 40,
        overlayY: 270,
        overlayWidth: 100,
        overlayHeight: 80,
        overlayShape: "rectangle",
        baseCostMin: 600,
        baseCostMax: 3500,
        vatCostMin: 690,
        vatCostMax: 4025,
      },
    ],
  },
  {
    status: "WIP" as const,
    description:
      "Single-vehicle incident on the Riyadh-Dammam highway. Driver reports hitting a road obstacle at speed. Front bumper and hood show significant impact damage.",
    najmReference: "NAJM-2025-00089",
    fraudRiskScore: 72,
    aiSummary:
      "High-velocity single-vehicle impact. Two primary claims identified: front bumper and hood. Fraud risk elevated — recommend field inspection.",
    aiTechnicalReport:
      "Front bumper exhibits full-width crush deformation consistent with high-speed impact. Hood shows crumple zone activation on passenger side. Sensor bar intact but mounting bracket bent. Recommend structural scan before repair quote.",
    policyHolderIndex: 2,
    claims: [
      {
        // taxonomy: "Sensor-integrated bumper damage" — Front Bumper Damage, Moderate-Severe, 2500-7000
        claimName: "Sensor-integrated bumper damage",
        category: "Front Bumper Damage",
        confidence: 89,
        severity: "Moderate-Severe",
        technicalSummary: "Full-width crush deformation, PDC sensor zone at risk",
        technicalAnalysis:
          "Front bumper shows full-width crush across the lower fascia with impact energy absorbed by the foam liner. PDC sensor bar mounting bracket bent — ADAS sensor bar proximity requires inspection before repair quote.",
        recallPercentage: 65,
        overlayX: 80,
        overlayY: 340,
        overlayWidth: 480,
        overlayHeight: 100,
        overlayShape: "rectangle",
        baseCostMin: 2500,
        baseCostMax: 7000,
        vatCostMin: 2875,
        vatCostMax: 8050,
      },
      {
        // taxonomy: "Creased hood" — Hood Damage, Moderate, 1800-3500
        claimName: "Creased hood",
        category: "Hood Damage",
        confidence: 82,
        severity: "Moderate",
        technicalSummary: "Passenger-side crease, hood release intact",
        technicalAnalysis:
          "Hood shows crumple activation on passenger side with approximately 8cm vertical displacement and a visible crease line. Hood release mechanism functional. Metal deformation exceeds PDR limits — repaint or panel replacement required.",
        recallPercentage: 73,
        overlayX: 160,
        overlayY: 140,
        overlayWidth: 320,
        overlayHeight: 180,
        overlayShape: "rectangle",
        baseCostMin: 1800,
        baseCostMax: 3500,
        vatCostMin: 2070,
        vatCostMax: 4025,
      },
    ],
  },
  {
    status: "APPROVED" as const,
    description:
      "Parking lot collision. Adjacent vehicle door struck the driver-side door while parked. Minor cosmetic damage only.",
    najmReference: "NAJM-2025-00112",
    fraudRiskScore: 5,
    aiSummary:
      "Minor parking impact. Single claim identified. Low complexity repair.",
    aiTechnicalReport:
      "Driver-side door shows a 15cm dent at approximately mid-height. Paint transfer visible from a light-colored vehicle. PDR assessment recommended before painting.",
    policyHolderIndex: 1,
    claims: [
      {
        claimName: "Door dent",
        category: "Door Damage",
        confidence: 88,
        severity: "Moderate",
        technicalSummary: "Single impact dent, PDR candidate",
        technicalAnalysis:
          "Mid-panel dent measuring approximately 15cm diameter. No crease or paint breach. Excellent PDR candidate.",
        recallPercentage: 79,
        overlayX: 120,
        overlayY: 200,
        overlayWidth: 160,
        overlayHeight: 100,
        overlayShape: "rectangle",
        baseCostMin: 800,
        baseCostMax: 2500,
        vatCostMin: 920,
        vatCostMax: 2875,
      },
    ],
  },
  {
    status: "WIP" as const,
    description:
      "Intersection collision. Third-party vehicle ran a red light and struck the front-left of insured vehicle. Airbag deployment on driver side.",
    najmReference: "NAJM-2025-00134",
    fraudRiskScore: 34,
    aiSummary:
      "Side-impact collision with airbag deployment. Three claims identified. Driver-side front quarter panel and airbag system are primary cost drivers.",
    aiTechnicalReport:
      "Front-left impact with T-bone vector. Driver airbag deployed — confirms significant deceleration event. Front-left quarter panel deformed beyond PDR threshold. Wheel arch liner displaced. Full structural scan mandatory before any repair authorization.",
    policyHolderIndex: 3,
    claims: [
      {
        // taxonomy: "Single airbag deployment" — Airbags & Safety Systems, Severe, 3000-10000
        claimName: "Single airbag deployment",
        category: "Airbags & Safety Systems",
        confidence: 97,
        severity: "Severe",
        technicalSummary: "Driver airbag deployed, full SRS replacement required",
        technicalAnalysis:
          "Driver frontal airbag has deployed. SRS control module must be replaced as it cannot be reset per manufacturer specification. Seat belt pretensioner on driver side also triggered — replacement mandatory.",
        recallPercentage: 82,
        overlayX: 200,
        overlayY: 150,
        overlayWidth: 200,
        overlayHeight: 160,
        overlayShape: "circle",
        baseCostMin: 3000,
        baseCostMax: 10000,
        vatCostMin: 3450,
        vatCostMax: 11500,
      },
      {
        // taxonomy: "Deep side impact" — Door Damage, Severe, 3000-12000
        claimName: "Deep side impact",
        category: "Door Damage",
        confidence: 93,
        severity: "Severe",
        technicalSummary: "Front-left door major impact, hinge pillar stress marks",
        technicalAnalysis:
          "Front-left door shows deep side impact deformation extending beyond PDR repair limits. Inner wheel arch liner displaced. Door hinge pillar shows stress marks — structural integrity assessment required before any repair authorization.",
        recallPercentage: 66,
        overlayX: 30,
        overlayY: 180,
        overlayWidth: 210,
        overlayHeight: 180,
        overlayShape: "rectangle",
        baseCostMin: 3000,
        baseCostMax: 12000,
        vatCostMin: 3450,
        vatCostMax: 13800,
      },
      {
        // taxonomy: "Wheel arch deformation" — Fender Damage, Severe, 3000-7000
        claimName: "Wheel arch deformation",
        category: "Fender Damage",
        confidence: 78,
        severity: "Severe",
        technicalSummary: "Front-left wheel arch deformed, structural concern",
        technicalAnalysis:
          "Front-left wheel arch deformed from lateral impact. Fender liner partially detached. Rim shows scuffing consistent with the collision vector. Tyre sidewall requires inspection for hidden delamination. Structural scan recommended.",
        recallPercentage: 61,
        overlayX: 20,
        overlayY: 330,
        overlayWidth: 160,
        overlayHeight: 120,
        overlayShape: "rectangle",
        baseCostMin: 3000,
        baseCostMax: 7000,
        vatCostMin: 3450,
        vatCostMax: 8050,
      },
    ],
  },
];

export async function seedDemoDataIfNeeded(): Promise<void> {
  const existing = await db.select().from(accidentsTable).limit(1);
  if (existing.length > 0) {
    logger.info("Demo data already exists, skipping seed");
    return;
  }

  logger.info("Seeding demo data...");

  for (let i = 0; i < DEMO_ACCIDENTS.length; i++) {
    const demo = DEMO_ACCIDENTS[i];
    const phData = MOCK_POLICY_HOLDERS[demo.policyHolderIndex];

    const [ph] = await db
      .insert(policyHoldersTable)
      .values(phData)
      .returning();

    const [accident] = await db
      .insert(accidentsTable)
      .values({
        status: demo.status,
        description: demo.description,
        najmReference: demo.najmReference,
        fraudRiskScore: demo.fraudRiskScore,
        aiSummary: demo.aiSummary,
        aiTechnicalReport: demo.aiTechnicalReport,
        policyHolderId: ph.id,
      })
      .returning();

    if (demo.claims.length > 0) {
      await db.insert(damageClaimsTable).values(
        demo.claims.map((c) => ({
          accidentId: accident.id,
          ...c,
          accepted: true,
          manuallyEdited: false,
          editHistory: "[]",
        })),
      );
    }

    // Seed placeholder images for all demo accidents
    const uploadsDir = ensureUploadsDir();
    const img1Filename = `demo-${accident.id}-front.png`;
    const img2Filename = `demo-${accident.id}-rear.png`;
    const img1Url = writePlaceholderImage(uploadsDir, img1Filename, PLACEHOLDER_PNG_B64);
    const img2Url = writePlaceholderImage(uploadsDir, img2Filename, PLACEHOLDER2_PNG_B64);

    await db.insert(uploadedImagesTable).values([
      {
        accidentId: accident.id,
        imageUrl: img1Url,
        validationStatus: "VALID",
        validationMessage: "Image validated successfully",
      },
      {
        accidentId: accident.id,
        imageUrl: img2Url,
        validationStatus: "VALID",
        validationMessage: "Image validated successfully",
      },
    ]);

    const systemId = anonymizeUserId("SYSTEM");
    await db.insert(eventLogsTable).values({
      accidentId: accident.id,
      actorType: "SYSTEM",
      eventType: "accident_created",
      metadata: JSON.stringify({ source: "seed", najmReference: demo.najmReference }),
      anonymizedUserId: systemId,
    });

    if (demo.status === "ESCALATED" || demo.status === "APPROVED") {
      const agentId = anonymizeUserId("AGENT");
      await db.insert(eventLogsTable).values({
        accidentId: accident.id,
        actorType: "AGENT",
        eventType: "accident_escalated",
        metadata: JSON.stringify({ status: "ESCALATED" }),
        anonymizedUserId: agentId,
      });
    }
    if (demo.status === "APPROVED") {
      const adjId = anonymizeUserId("ADJUSTER");
      await db.insert(eventLogsTable).values({
        accidentId: accident.id,
        actorType: "ADJUSTER",
        eventType: "accident_approved",
        metadata: JSON.stringify({ status: "APPROVED" }),
        anonymizedUserId: adjId,
      });
    }
  }

  logger.info({ count: DEMO_ACCIDENTS.length }, "Demo data seeded");
}
