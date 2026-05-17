import {
  pgTable,
  serial,
  text,
  integer,
  real,
  boolean,
  timestamp,
  pgEnum,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const accidentStatusEnum = pgEnum("accident_status", [
  "WIP",
  "ESCALATED",
  "APPROVED",
  "REJECTED",
]);

export const imageValidationStatusEnum = pgEnum("image_validation_status", [
  "PENDING",
  "VALID",
  "INVALID",
]);

export const actorTypeEnum = pgEnum("actor_type", [
  "AGENT",
  "ADJUSTER",
  "SYSTEM",
]);

export const policyHoldersTable = pgTable("policy_holders", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  policyNumber: text("policy_number").notNull(),
  claimsHistoryCount: integer("claims_history_count").notNull().default(0),
  fraudRiskScore: real("fraud_risk_score").notNull().default(0),
  loyaltyYears: integer("loyalty_years").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const accidentsTable = pgTable("accidents", {
  id: serial("id").primaryKey(),
  status: accidentStatusEnum("status").notNull().default("WIP"),
  description: text("description").notNull(),
  najmReference: text("najm_reference").notNull(),
  fraudRiskScore: real("fraud_risk_score"),
  aiSummary: text("ai_summary"),
  aiTechnicalReport: text("ai_technical_report"),
  policyHolderId: integer("policy_holder_id")
    .notNull()
    .references(() => policyHoldersTable.id),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const uploadedImagesTable = pgTable("uploaded_images", {
  id: serial("id").primaryKey(),
  accidentId: integer("accident_id")
    .notNull()
    .references(() => accidentsTable.id),
  imageUrl: text("image_url").notNull(),
  validationStatus: imageValidationStatusEnum("validation_status")
    .notNull()
    .default("PENDING"),
  validationMessage: text("validation_message"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const claimsTaxonomyTable = pgTable("claims_taxonomy", {
  id: serial("id").primaryKey(),
  damageName: text("damage_name").notNull().unique(),
  category: text("category").notNull(),
  severity: text("severity").notNull(),
  estimatedCostSar: text("estimated_cost_sar").notNull(),
  notes: text("notes"),
  estimatedPrecision: real("estimated_precision"),
  estimatedRecall: real("estimated_recall"),
});

export const damageClaimsTable = pgTable("damage_claims", {
  id: serial("id").primaryKey(),
  accidentId: integer("accident_id")
    .notNull()
    .references(() => accidentsTable.id),
  uploadedImageId: integer("uploaded_image_id").references(() => uploadedImagesTable.id),
  claimName: text("claim_name").notNull(),
  category: text("category"),
  confidence: real("confidence").notNull(),
  severity: text("severity").notNull(),
  technicalSummary: text("technical_summary"),
  technicalAnalysis: text("technical_analysis"),
  recallPercentage: real("recall_percentage"),
  overlayX: real("overlay_x"),
  overlayY: real("overlay_y"),
  overlayWidth: real("overlay_width"),
  overlayHeight: real("overlay_height"),
  overlayShape: text("overlay_shape"),
  baseCostMin: real("base_cost_min"),
  baseCostMax: real("base_cost_max"),
  vatCostMin: real("vat_cost_min"),
  vatCostMax: real("vat_cost_max"),
  accepted: boolean("accepted"),
  manuallyEdited: boolean("manually_edited").notNull().default(false),
  editReason: text("edit_reason"),
  editHistory: text("edit_history").default("[]"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const eventLogsTable = pgTable("event_logs", {
  id: serial("id").primaryKey(),
  accidentId: integer("accident_id").references(() => accidentsTable.id),
  actorType: actorTypeEnum("actor_type").notNull(),
  eventType: text("event_type").notNull(),
  metadata: text("metadata"),
  anonymizedUserId: text("anonymized_user_id").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// Insert schemas
export const insertPolicyHolderSchema = createInsertSchema(
  policyHoldersTable,
).omit({ id: true, createdAt: true });
export const insertAccidentSchema = createInsertSchema(accidentsTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});
export const insertDamageClaimSchema = createInsertSchema(
  damageClaimsTable,
).omit({ id: true, createdAt: true, updatedAt: true });
export const insertEventLogSchema = createInsertSchema(eventLogsTable).omit({
  id: true,
  createdAt: true,
});
export const insertUploadedImageSchema = createInsertSchema(
  uploadedImagesTable,
).omit({ id: true, createdAt: true });

// Types
export type PolicyHolder = typeof policyHoldersTable.$inferSelect;
export type InsertPolicyHolder = z.infer<typeof insertPolicyHolderSchema>;
export type Accident = typeof accidentsTable.$inferSelect;
export type InsertAccident = z.infer<typeof insertAccidentSchema>;
export type DamageClaim = typeof damageClaimsTable.$inferSelect;
export type InsertDamageClaim = z.infer<typeof insertDamageClaimSchema>;
export type EventLog = typeof eventLogsTable.$inferSelect;
export type InsertEventLog = z.infer<typeof insertEventLogSchema>;
export type UploadedImage = typeof uploadedImagesTable.$inferSelect;
export type InsertUploadedImage = z.infer<typeof insertUploadedImageSchema>;
export type ClaimsTaxonomy = typeof claimsTaxonomyTable.$inferSelect;
