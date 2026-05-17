import { DamageClaim } from "@workspace/api-client-react";
import { useState, useEffect } from "react";
import { Badge } from "@/components/ui/badge";
import { CheckCircle2, XCircle, Clock } from "lucide-react";

interface UploadedImage {
  id: number;
  imageUrl: string;
  validationStatus: string;
  validationMessage?: string | null;
}

interface ImageViewerProps {
  images: UploadedImage[];
  claims: DamageClaim[];
  hoveredClaimId: number | null;
}

function StatusBadge({ status, message }: { status: string; message?: string | null }) {
  if (status === "VALID") return null;
  if (status === "PENDING") {
    return (
      <div className="absolute top-2 left-2 flex items-center gap-1.5 bg-amber-500/90 text-white text-[10px] font-semibold px-2 py-1 rounded backdrop-blur-sm">
        <Clock className="w-3 h-3 animate-spin" />
        Validating…
      </div>
    );
  }
  return (
    <div
      className="absolute top-2 left-2 flex items-center gap-1.5 bg-destructive/90 text-destructive-foreground text-[10px] font-semibold px-2 py-1 rounded backdrop-blur-sm max-w-[80%]"
      title={message ?? undefined}
    >
      <XCircle className="w-3 h-3 shrink-0" />
      <span className="truncate">{message ?? "Validation failed"}</span>
    </div>
  );
}

export function ImageViewer({ images, claims, hoveredClaimId }: ImageViewerProps) {
  const [selectedImage, setSelectedImage] = useState<number>(0);
  const [imgErrors, setImgErrors] = useState<Record<number, boolean>>({});

  // Show all images — valid, invalid, and pending — so users can always see what was uploaded
  const allImages = images;
  const validImages = images.filter((img) => img.validationStatus === "VALID");

  // Determine whether claims carry image associations (new assessments will; old ones won't)
  const hasImageAssociation = claims.some((c) => c.uploadedImageId != null);

  // Auto-switch to the image that contains the hovered claim
  useEffect(() => {
    if (!hoveredClaimId || !hasImageAssociation) return;
    const claim = claims.find((c) => c.id === hoveredClaimId);
    if (!claim?.uploadedImageId) return;
    const idx = allImages.findIndex((img) => img.id === claim.uploadedImageId);
    if (idx !== -1 && idx !== selectedImage) {
      setSelectedImage(idx);
    }
  }, [hoveredClaimId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (allImages.length === 0) {
    return (
      <div className="aspect-video bg-muted/20 border border-dashed rounded-lg flex items-center justify-center">
        <p className="text-muted-foreground text-sm">No images uploaded yet.</p>
      </div>
    );
  }

  const safeIndex = Math.min(selectedImage, allImages.length - 1);
  const activeImage = allImages[safeIndex];
  const isValid = activeImage.validationStatus === "VALID";

  // Only render SVG overlays on valid images that were used in an assessment
  const activeClaims = isValid
    ? hasImageAssociation
      ? claims.filter((c) => c.uploadedImageId == null || c.uploadedImageId === activeImage.id)
      : claims
    : [];

  return (
    <div className="space-y-3">
      <div className="relative aspect-[4/3] rounded-lg border overflow-hidden bg-black/5">
        {imgErrors[activeImage.id] ? (
          <div className="absolute inset-0 flex items-center justify-center text-muted-foreground text-sm">
            Preview unavailable
          </div>
        ) : (
          <img
            key={activeImage.id}
            src={activeImage.imageUrl}
            alt="Accident assessment"
            className={`w-full h-full object-contain transition-opacity ${!isValid ? "opacity-60" : ""}`}
            onError={() => setImgErrors((prev) => ({ ...prev, [activeImage.id]: true }))}
          />
        )}

        <StatusBadge status={activeImage.validationStatus} message={activeImage.validationMessage} />

        {/* SVG Overlays — coordinate space matches AI output: 640×480 */}
        {isValid && (
          <svg
            className="absolute inset-0 w-full h-full pointer-events-none"
            viewBox="0 0 640 480"
            preserveAspectRatio="none"
          >
            {activeClaims.map((claim, idx) => {
              if (!claim.overlayWidth || !claim.overlayHeight || !claim.overlayX || !claim.overlayY)
                return null;
              if (hoveredClaimId !== claim.id) return null;

              const strokeColor =
                claim.accepted === false
                  ? "hsl(var(--destructive))"
                  : "hsl(var(--primary))";

              return (
                <g key={claim.id}>
                  {claim.overlayShape === "circle" ? (
                    <ellipse
                      cx={claim.overlayX + claim.overlayWidth / 2}
                      cy={claim.overlayY + claim.overlayHeight / 2}
                      rx={claim.overlayWidth / 2}
                      ry={claim.overlayHeight / 2}
                      fill={strokeColor}
                      fillOpacity={0.2}
                      stroke={strokeColor}
                      strokeWidth="1.5"
                      vectorEffect="non-scaling-stroke"
                    />
                  ) : (
                    <rect
                      x={claim.overlayX}
                      y={claim.overlayY}
                      width={claim.overlayWidth}
                      height={claim.overlayHeight}
                      fill={strokeColor}
                      fillOpacity={0.2}
                      stroke={strokeColor}
                      strokeWidth="1.5"
                      vectorEffect="non-scaling-stroke"
                      rx="1"
                    />
                  )}
                  <text
                    x={(claim.overlayX ?? 0) + 4}
                    y={
                      (claim.overlayY ?? 0) - 6 > 0
                        ? (claim.overlayY ?? 0) - 6
                        : (claim.overlayY ?? 0) + (claim.overlayHeight ?? 0) + 16
                    }
                    fill="white"
                    fontSize="16"
                    fontWeight="bold"
                    filter="url(#solid-bg)"
                  >
                    #{idx + 1}
                  </text>
                </g>
              );
            })}

            <defs>
              <filter x="0" y="0" width="1" height="1" id="solid-bg">
                <feFlood floodColor="black" floodOpacity="0.7" result="bg" />
                <feMerge>
                  <feMergeNode in="bg" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>
          </svg>
        )}

        <div className="absolute top-2 right-2 flex gap-1">
          {isValid && (
            <div className="bg-black/50 text-white text-[10px] px-2 py-1 rounded backdrop-blur-sm">
              AI Enhanced
            </div>
          )}
          {isValid && hasImageAssociation && allImages.length > 1 && (
            <div className="bg-black/50 text-white text-[10px] px-2 py-1 rounded backdrop-blur-sm">
              {activeClaims.length} claim{activeClaims.length !== 1 ? "s" : ""} here
            </div>
          )}
        </div>
      </div>

      {/* Thumbnail strip — shown whenever there are multiple images */}
      {allImages.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {allImages.map((img, idx) => {
            const imgIsValid = img.validationStatus === "VALID";
            const claimCount = imgIsValid && hasImageAssociation
              ? claims.filter((c) => c.uploadedImageId === img.id).length
              : 0;
            return (
              <button
                key={img.id}
                onClick={() => setSelectedImage(idx)}
                className={`relative flex-shrink-0 w-20 h-16 rounded-md overflow-hidden border-2 transition-all ${
                  safeIndex === idx
                    ? "border-primary ring-2 ring-primary/20"
                    : "border-transparent opacity-70 hover:opacity-100"
                }`}
                title={img.validationStatus === "INVALID" ? (img.validationMessage ?? "Validation failed") : undefined}
              >
                <img
                  src={img.imageUrl}
                  alt={`Image ${idx + 1}`}
                  className={`w-full h-full object-cover ${!imgIsValid ? "opacity-50" : ""}`}
                />
                {/* Status indicator icon */}
                <span className="absolute bottom-0.5 left-0.5">
                  {img.validationStatus === "VALID" && imgIsValid && claimCount > 0 && (
                    <span className="bg-primary text-primary-foreground text-[9px] font-bold px-1 rounded">
                      {claimCount}
                    </span>
                  )}
                  {img.validationStatus === "INVALID" && (
                    <XCircle className="w-3.5 h-3.5 text-destructive drop-shadow" />
                  )}
                  {img.validationStatus === "PENDING" && (
                    <Clock className="w-3.5 h-3.5 text-amber-400 drop-shadow animate-spin" />
                  )}
                  {img.validationStatus === "VALID" && (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 drop-shadow" />
                  )}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Single-image status row — shown for single images that aren't valid */}
      {allImages.length === 1 && !isValid && (
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          {activeImage.validationStatus === "INVALID" && (
            <>
              <XCircle className="w-3.5 h-3.5 text-destructive shrink-0" />
              <span>{activeImage.validationMessage ?? "Image failed validation — it may still be viewed but cannot be used for AI assessment."}</span>
            </>
          )}
          {activeImage.validationStatus === "PENDING" && (
            <>
              <Clock className="w-3.5 h-3.5 text-amber-500 shrink-0 animate-spin" />
              <span>Validating image…</span>
            </>
          )}
        </div>
      )}

      {/* Valid-images count when some are invalid */}
      {allImages.length > 1 && validImages.length < allImages.length && (
        <p className="text-xs text-muted-foreground">
          {validImages.length} of {allImages.length} images passed validation and can be used for AI assessment.
        </p>
      )}
    </div>
  );
}
