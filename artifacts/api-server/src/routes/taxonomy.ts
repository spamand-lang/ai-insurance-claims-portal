import { Router } from "express";
import { db, claimsTaxonomyTable } from "@workspace/db";

const router = Router();

// GET /claims-taxonomy
router.get("/claims-taxonomy", async (_req, res) => {
  const taxonomy = await db.select().from(claimsTaxonomyTable);
  res.json(taxonomy);
});

export default router;
