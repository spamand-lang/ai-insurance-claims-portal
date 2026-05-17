import { openai } from "@workspace/integrations-openai-ai-server";
import { createRequire } from "module";
import { logger } from "./logger";
import { getAllTaxonomyNames, getCostForClaim } from "./taxonomy";

// Inline types matching OpenAI SDK's ChatCompletionContentPart shapes.
// Defined locally because 'openai' is a transitive dep (via the integrations lib)
// and is not directly listed in this package's dependencies.
interface ContentPartText {
  type: "text";
  text: string;
}
interface ContentPartImage {
  type: "image_url";
  image_url: { url: string; detail?: "auto" | "low" | "high" };
}
type UserContentPart = ContentPartText | ContentPartImage;

const require = createRequire(import.meta.url);
// sharp is a native module — require() is safer than ESM import for native addons
let sharp: typeof import("sharp") | null = null;
try {
  sharp = require("sharp");
} catch {
  logger.warn("sharp not available — dimension/blur checks will be skipped");
}

const MIN_WIDTH = 200;
const MIN_HEIGHT = 200;
// Laplacian variance threshold: below this the image is considered blurry
const BLUR_VARIANCE_THRESHOLD = 40;

async function checkDimensionsAndBlur(
  imageBuffer: Buffer,
): Promise<{ valid: boolean; message: string } | null> {
  if (!sharp) return null;
  try {
    const instance = sharp(imageBuffer);
    const metadata = await instance.metadata();

    if (!metadata.width || !metadata.height) return null;

    if (metadata.width < MIN_WIDTH || metadata.height < MIN_HEIGHT) {
      return {
        valid: false,
        message: `Image too small (${metadata.width}×${metadata.height}px). Minimum size is ${MIN_WIDTH}×${MIN_HEIGHT}px.`,
      };
    }

    // Compute Laplacian variance as a blur indicator:
    // Convert to grayscale, apply Laplacian kernel, compute pixel variance.
    const { data, info } = await instance
      .greyscale()
      .resize(320, 240, { fit: "inside" })
      .convolve({
        width: 3,
        height: 3,
        kernel: [0, 1, 0, 1, -4, 1, 0, 1, 0],
      })
      .raw()
      .toBuffer({ resolveWithObject: true });

    const n = info.width * info.height;
    let sum = 0;
    let sumSq = 0;
    for (let i = 0; i < n; i++) {
      const v = data[i];
      sum += v;
      sumSq += v * v;
    }
    const mean = sum / n;
    const variance = sumSq / n - mean * mean;

    if (variance < BLUR_VARIANCE_THRESHOLD) {
      return {
        valid: false,
        message: `Image appears blurry or underexposed (sharpness score: ${variance.toFixed(1)}). Please upload a clearer photo.`,
      };
    }

    return null; // All local checks passed
  } catch (err) {
    logger.warn({ err }, "Local image quality check failed — continuing to AI validation");
    return null;
  }
}

export interface OverlayCoords {
  x: number;
  y: number;
  width: number;
  height: number;
  shape: "rectangle" | "circle";
}

export interface AiClaim {
  claim_name: string;
  confidence: number;
  severity: string;
  technical_summary: string;
  technical_analysis: string;
  recall_percentage: number;
  overlay: OverlayCoords;
}

export interface AiAssessmentResult {
  overall_summary: string;
  technical_report: string;
  claims: AiClaim[];
}

export interface EnrichedClaim extends AiClaim {
  baseCostMin: number | null;
  baseCostMax: number | null;
  vatCostMin: number | null;
  vatCostMax: number | null;
  category: string | null;
}

export async function validateImageWithAI(
  imageBase64: string,
  mimeType: string,
): Promise<{ valid: boolean; message: string }> {
  // Run deterministic local checks first (dimension + blur) before spending AI tokens
  const imageBuffer = Buffer.from(imageBase64, "base64");
  const localCheck = await checkDimensionsAndBlur(imageBuffer);
  if (localCheck !== null) {
    return localCheck; // Fail fast — no need to call AI
  }

  try {
    const response = await openai.chat.completions.create({
      model: "gpt-5-mini",
      max_completion_tokens: 200,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "image_url",
              image_url: {
                url: `data:${mimeType};base64,${imageBase64}`,
                detail: "low",
              },
            },
            {
              type: "text",
              text: 'Assess if this image is suitable for car damage inspection. Reply ONLY with JSON: {"valid": true/false, "message": "reason if invalid, or OK if valid"}. Invalid if: blurry, pixelated, not showing a vehicle, too dark, irrelevant.',
            },
          ],
        },
      ],
    });

    const content = response.choices[0]?.message?.content ?? "";
    try {
      // Extract JSON from potential markdown code blocks
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        logger.warn({ content }, "AI validation returned no JSON — marking invalid");
        return { valid: false, message: "Unexpected validation response — please re-upload the image" };
      }
      const parsed = JSON.parse(jsonMatch[0]) as { valid: boolean | string; message: string };
      // Normalise boolean — model sometimes returns "true"/"false" strings
      const isValid = parsed.valid === true || parsed.valid === "true";
      if (typeof parsed.valid !== "boolean" && typeof parsed.valid !== "string") {
        logger.warn({ content }, "AI validation returned unexpected JSON shape — marking invalid");
        return { valid: false, message: "Unexpected validation response — please re-upload the image" };
      }
      return { valid: isValid, message: parsed.message ?? (isValid ? "OK" : "Invalid image") };
    } catch {
      logger.warn({ content }, "AI validation returned non-JSON — marking invalid");
      return { valid: false, message: "Unexpected validation response — please re-upload the image" };
    }
  } catch (err) {
    logger.warn({ err }, "AI image validation failed, marking as invalid");
    return { valid: false, message: "Validation service unavailable — please re-upload the image" };
  }
}

export interface ImageInput {
  base64: string;
  mimeType: string;
}

export async function runDamageAssessment(
  images: ImageInput[],
  description: string,
): Promise<AiAssessmentResult> {
  const taxonomyNames = await getAllTaxonomyNames();

  const systemPrompt = `You are an expert vehicle damage assessor for an insurance company.
You MUST ONLY use claim names from the provided taxonomy list below. Do not invent claim names.
Do NOT include cost or price information — that is handled separately.

ALLOWED CLAIM NAMES (use EXACTLY these names, no variations):
${taxonomyNames.map((n) => `- ${n}`).join("\n")}

You MUST return ONLY valid JSON in this exact format:
{
  "overall_summary": "Brief overall assessment of the damage",
  "technical_report": "Detailed technical report of all damages",
  "claims": [
    {
      "claim_name": "EXACT name from taxonomy list",
      "confidence": 85,
      "severity": "Minor|Moderate|Severe|Minor-Moderate|Moderate-Severe|Total Loss Risk",
      "technical_summary": "One sentence technical summary",
      "technical_analysis": "Detailed technical analysis",
      "recall_percentage": 80,
      "overlay": {
        "x": 100,
        "y": 150,
        "width": 200,
        "height": 100,
        "shape": "rectangle"
      }
    }
  ]
}

Rules:
- confidence: integer 0-100
- recall_percentage: integer 0-100 (how well the AI can detect this type from the image quality)
- overlay coordinates are pixel positions on a 640x480 reference image
- shape must be "rectangle" or "circle"
- Only identify claims that are clearly visible in the images
- Do not fabricate damage that is not visible`;

  const textPart: ContentPartText = {
    type: "text",
    text: `Accident description: ${description}\n\nAnalyze the following car damage images and identify all visible damages using only the allowed claim names.`,
  };

  const imageParts: ContentPartImage[] = images.slice(0, 3).map((img) => ({
    type: "image_url",
    image_url: {
      url: `data:${img.mimeType};base64,${img.base64}`,
      detail: "high",
    },
  }));

  const userContent: UserContentPart[] = [
    textPart,
    ...imageParts,
  ];

  const response = await openai.chat.completions.create({
    model: "gpt-5.4",
    max_completion_tokens: 4096,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userContent },
    ],
  });

  const content = response.choices[0]?.message?.content ?? "";

  // Extract JSON from response (handle markdown code blocks)
  const jsonMatch = content.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error("AI did not return valid JSON");
  }

  const result: AiAssessmentResult = JSON.parse(jsonMatch[0]);

  // Validate claim names against taxonomy
  const validNames = new Set(taxonomyNames);
  result.claims = result.claims.filter((claim) => {
    if (!validNames.has(claim.claim_name)) {
      logger.warn({ claimName: claim.claim_name }, "AI returned invalid claim name, filtering out");
      return false;
    }
    return true;
  });

  return result;
}

export async function enrichClaimsWithCosts(
  claims: AiClaim[],
): Promise<EnrichedClaim[]> {
  const enriched: EnrichedClaim[] = [];
  for (const claim of claims) {
    const costs = await getCostForClaim(claim.claim_name);
    enriched.push({
      ...claim,
      baseCostMin: costs?.baseCostMin ?? null,
      baseCostMax: costs?.baseCostMax ?? null,
      vatCostMin: costs?.vatCostMin ?? null,
      vatCostMax: costs?.vatCostMax ?? null,
      category: costs?.category ?? null,
    });
  }
  return enriched;
}
