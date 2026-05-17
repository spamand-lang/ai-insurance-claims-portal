import { readFileSync } from "fs";
import { parse } from "csv-parse/sync";
import { join } from "path";
import { eq } from "drizzle-orm";
import { db, claimsTaxonomyTable } from "@workspace/db";
import { logger } from "./logger";

export interface TaxonomyRow {
  damage_name: string;
  category: string;
  severity: string;
  estimated_cost_sar: string;
  notes: string;
  estimated_precision: string;
  estimated_recall: string;
}

export function parseCostRange(costStr: string): { min: number; max: number } {
  const parts = costStr.split("-").map((s) => parseFloat(s.trim()));
  if (parts.length === 2 && !isNaN(parts[0]) && !isNaN(parts[1])) {
    return { min: parts[0], max: parts[1] };
  }
  const single = parseFloat(costStr);
  return { min: single, max: single };
}

function findCsvPath(): string {
  const candidates = [
    join(process.cwd(), "../../data/claims_taxonomy.csv"),
    join(process.cwd(), "../../../data/claims_taxonomy.csv"),
    join(process.cwd(), "data/claims_taxonomy.csv"),
    "/home/runner/workspace/data/claims_taxonomy.csv",
  ];
  for (const p of candidates) {
    try {
      readFileSync(p, "utf-8");
      return p;
    } catch {
      // try next
    }
  }
  throw new Error("claims_taxonomy.csv not found in any expected location");
}

export async function seedTaxonomyIfNeeded(): Promise<void> {
  const existing = await db.select().from(claimsTaxonomyTable).limit(1);
  if (existing.length > 0) {
    logger.info("Taxonomy already seeded, skipping");
    return;
  }

  const csvPath = findCsvPath();
  const csvContent = readFileSync(csvPath, "utf-8");

  const rows: TaxonomyRow[] = parse(csvContent, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
  });

  await db.insert(claimsTaxonomyTable).values(
    rows.map((row) => ({
      damageName: row.damage_name,
      category: row.category,
      severity: row.severity,
      estimatedCostSar: row.estimated_cost_sar,
      notes: row.notes || null,
      estimatedPrecision: parseFloat(row.estimated_precision) || null,
      estimatedRecall: parseFloat(row.estimated_recall) || null,
    })),
  );

  logger.info({ count: rows.length }, "Taxonomy seeded from CSV");
}

export async function getCostForClaim(claimName: string): Promise<{
  baseCostMin: number;
  baseCostMax: number;
  vatCostMin: number;
  vatCostMax: number;
  category: string | null;
} | null> {
  const rows = await db
    .select()
    .from(claimsTaxonomyTable)
    .where(eq(claimsTaxonomyTable.damageName, claimName))
    .limit(1);

  if (rows.length === 0) return null;
  const row = rows[0];
  const { min, max } = parseCostRange(row.estimatedCostSar);
  const VAT = 1.15;
  return {
    baseCostMin: min,
    baseCostMax: max,
    vatCostMin: parseFloat((min * VAT).toFixed(2)),
    vatCostMax: parseFloat((max * VAT).toFixed(2)),
    category: row.category,
  };
}

export async function getAllTaxonomyNames(): Promise<string[]> {
  const rows = await db
    .select({ damageName: claimsTaxonomyTable.damageName })
    .from(claimsTaxonomyTable);
  return rows.map((r) => r.damageName);
}
