import { useState } from "react";
import { useParams, Link } from "react-router-dom";
import { Shell } from "@/components/layout/shell";
import {
  useGetAccident,
  getGetAccidentQueryKey,
  useApproveAccident,
  useRejectAccident,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { ArrowLeft, ShieldAlert, FileText, CheckCircle, XCircle, Clock, Brain } from "lucide-react";
import { getFraudRiskColor } from "@/lib/utils-app";
import { ImageViewer } from "@/components/claims/image-viewer";
import { ClaimCard } from "@/components/claims/claim-card";
import { RunningTotals } from "@/components/claims/running-totals";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";

/** Convert a camelCase or snake_case key to a human-readable label. */
function keyToLabel(key: string): string {
  const MAP: Record<string, string> = {
    claimCount: "Claims Identified",
    imageCount: "Images Processed",
    reason: "Reason",
    summary: "Summary",
    message: "Message",
    score: "Score",
    imagePath: "Image",
    imageId: "Image ID",
    status: "Status",
    filename: "File",
    actorType: "Actor",
    pendingCount: "Pending Images",
  };
  if (MAP[key]) return MAP[key];
  return key
    .replace(/_/g, " ")
    .replace(/([A-Z])/g, " $1")
    .replace(/^./, (c) => c.toUpperCase())
    .trim();
}

function EventMetadata({ raw }: { raw: string }) {
  try {
    const parsed = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return <p className="text-xs text-muted-foreground mt-1">{String(parsed)}</p>;
    }

    // Separate plain fields from old/new diff pairs
    type DiffRow = { label: string; oldVal: string; newVal: string };
    type PlainRow = { label: string; value: string };
    const diffRows: DiffRow[] = [];
    const plainRows: PlainRow[] = [];
    const seen = new Set<string>();

    for (const [k, v] of Object.entries(parsed)) {
      if (v === null || v === undefined || v === "") continue;
      if (seen.has(k)) continue;

      if (k.startsWith("old")) {
        const stem = k.slice(3); // e.g. "BaseCostMin"
        const newKey = "new" + stem;
        if (newKey in parsed) {
          seen.add(k);
          seen.add(newKey);
          const oldVal = String(v);
          const newVal = String(parsed[newKey] ?? "");
          if (oldVal !== newVal) {
            // Only use diff display when the value actually changed
            diffRows.push({ label: keyToLabel(stem), oldVal, newVal });
          } else {
            // Unchanged — render as a plain field
            plainRows.push({ label: keyToLabel(stem), value: oldVal });
          }
          continue;
        }
      }
      if (k.startsWith("new") && seen.has("old" + k.slice(3))) continue;

      seen.add(k);
      plainRows.push({ label: keyToLabel(k), value: String(v) });
    }

    const allEmpty = diffRows.length === 0 && plainRows.length === 0;
    if (allEmpty) return null;

    return (
      <div className="mt-2 space-y-1 text-xs">
        {plainRows.length > 0 && (
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
            {plainRows.map(({ label, value }) => (
              <div key={label} className="contents">
                <dt className="text-muted-foreground font-medium whitespace-nowrap">{label}:</dt>
                <dd className="text-foreground/80 break-words">{value}</dd>
              </div>
            ))}
          </dl>
        )}
        {diffRows.map(({ label, oldVal, newVal }) => (
          <div
            key={label}
            className="flex items-center gap-2 border border-red-300 dark:border-red-700/60 bg-red-50 dark:bg-red-950/25 rounded px-2 py-1"
          >
            <span className="text-red-700 dark:text-red-400 font-medium whitespace-nowrap shrink-0">
              {label}:
            </span>
            <span className="flex items-center gap-1.5 flex-wrap">
              <span className="line-through text-red-400 dark:text-red-600">{oldVal}</span>
              <span className="text-red-400 dark:text-red-500">→</span>
              <span className="font-semibold text-red-700 dark:text-red-300">{newVal}</span>
            </span>
          </div>
        ))}
      </div>
    );
  } catch {
    return <p className="text-xs text-muted-foreground mt-1">{raw}</p>;
  }
}

const EVENT_LABELS: Record<string, string> = {
  ACCIDENT_CREATED: "Accident Created",
  IMAGE_UPLOADED: "Image Uploaded",
  IMAGE_VALIDATED: "Image Validated",
  ASSESSMENT_RUN: "AI Assessment Completed",
  CLAIM_ACCEPTED: "Claim Accepted",
  CLAIM_EDITED: "Claim Adjusted",
  ACCIDENT_ESCALATED: "Escalated to Adjuster",
  ACCIDENT_APPROVED: "Claim Approved",
  ACCIDENT_REJECTED: "Claim Rejected",
};

function eventLabel(eventType: string): string {
  return EVENT_LABELS[eventType] ?? eventType.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export default function AdjusterAccidentDetail() {
  const params = useParams<{ id: string }>();
  const id = parseInt(params.id || "0", 10);

  const { data: accident, isLoading, error } = useGetAccident(id, {
    query: { enabled: !!id, queryKey: getGetAccidentQueryKey(id) },
  });

  const [hoveredClaimId, setHoveredClaimId] = useState<number | null>(null);
  const [actionDialog, setActionDialog] = useState<"APPROVE" | "REJECT" | null>(null);
  const [actionReason, setActionReason] = useState("");

  const queryClient = useQueryClient();
  const { toast } = useToast();

  const approveAccident = useApproveAccident();
  const rejectAccident = useRejectAccident();

  if (error) {
    return (
      <Shell role="ADJUSTER">
        <div className="flex flex-col items-center justify-center h-[50vh]">
          <ShieldAlert className="h-10 w-10 text-destructive mb-4" />
          <h2 className="text-xl font-bold">Error loading accident</h2>
          <p className="text-muted-foreground">The accident report could not be found.</p>
          <Button variant="outline" className="mt-4" asChild>
            <Link to="/adjuster">Return to Dashboard</Link>
          </Button>
        </div>
      </Shell>
    );
  }

  if (isLoading || !accident) {
    return (
      <Shell role="ADJUSTER">
        <div className="space-y-6">
          <Skeleton className="h-10 w-1/3" />
          <Skeleton className="h-[400px] w-full" />
          <div className="grid grid-cols-3 gap-6">
            <Skeleton className="h-48" />
            <Skeleton className="h-48 col-span-2" />
          </div>
        </div>
      </Shell>
    );
  }

  const handleAction = () => {
    if (!actionDialog) return;
    const mutation = actionDialog === "APPROVE" ? approveAccident : rejectAccident;
    mutation.mutate(
      { id, data: { reason: actionReason || undefined } },
      {
        onSuccess: () => {
          toast({
            title: actionDialog === "APPROVE" ? "Approved" : "Rejected",
            description: `Accident has been ${actionDialog.toLowerCase()}ed.`,
          });
          queryClient.invalidateQueries({ queryKey: getGetAccidentQueryKey(id) });
          setActionDialog(null);
          setActionReason("");
        },
      }
    );
  };

  const isEscalated = accident.status === "ESCALATED";
  const hasClaims = accident.damageClaims.length > 0;

  return (
    <Shell role="ADJUSTER" title={`Adjudication: ${accident.najmReference}`}>
      {/* ── Page header ── */}
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Button variant="ghost" size="sm" asChild className="mb-2 -ml-2 text-muted-foreground">
            <Link to="/adjuster">
              <ArrowLeft className="h-4 w-4 mr-1" /> Back to Queue
            </Link>
          </Button>
          <div className="flex items-center gap-3">
            <h2 className="text-2xl font-bold tracking-tight">{accident.najmReference}</h2>
            <Badge
              variant={
                accident.status === "WIP"
                  ? "outline"
                  : accident.status === "ESCALATED"
                  ? "destructive"
                  : accident.status === "APPROVED"
                  ? "default"
                  : "secondary"
              }
              className="uppercase"
            >
              {accident.status}
            </Badge>
          </div>
        </div>
        <div className="flex gap-2">
          {isEscalated && (
            <>
              <Button
                variant="destructive"
                onClick={() => setActionDialog("REJECT")}
                disabled={rejectAccident.isPending || approveAccident.isPending}
              >
                <XCircle className="h-4 w-4 mr-2" /> Reject Claim
              </Button>
              <Button
                className="bg-emerald-600 hover:bg-emerald-700 hover-elevate"
                onClick={() => setActionDialog("APPROVE")}
                disabled={rejectAccident.isPending || approveAccident.isPending}
              >
                <CheckCircle className="h-4 w-4 mr-2" /> Approve Claim
              </Button>
            </>
          )}
        </div>
      </div>

      {/* ── Full-width Damage Assessment ── */}
      <Card className="mb-6">
        <CardHeader className="pb-3 border-b bg-muted/10">
          <CardTitle className="text-lg">Damage Assessment</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="grid md:grid-cols-2">
            <div className="p-4 border-r bg-black/5">
              <ImageViewer
                images={accident.uploadedImages}
                claims={accident.damageClaims}
                hoveredClaimId={hoveredClaimId}
              />
            </div>

            <div className="p-4 bg-background">
              {!hasClaims ? (
                <div className="h-full flex flex-col items-center justify-center text-center p-6 text-muted-foreground">
                  <Brain className="h-12 w-12 mb-4 opacity-20" />
                  <p>No claims assessed yet.</p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-semibold">Identified Damage</h3>
                    <Badge variant="secondary">{accident.damageClaims.length} items</Badge>
                  </div>

                  <div className="space-y-2 max-h-[500px] overflow-y-auto pr-1 custom-scrollbar">
                    {[...accident.damageClaims]
                      .sort((a, b) => b.confidence - a.confidence)
                      .map((claim, idx) => (
                        <ClaimCard
                          key={claim.id}
                          claim={claim}
                          accidentId={accident.id}
                          index={idx}
                          actorType="ADJUSTER"
                          onHover={setHoveredClaimId}
                          readOnly={!isEscalated}
                        />
                      ))}
                  </div>

                  <RunningTotals claims={accident.damageClaims} />
                </div>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* ── Info row: [Accident Report + Policyholder stacked] | [AI Summary wide] ── */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">

        {/* Left: Accident Report + Policyholder stacked */}
        <div className="space-y-6">
          <Card>
            <CardHeader className="pb-3 border-b bg-muted/10">
              <CardTitle className="text-lg flex items-center">
                <FileText className="h-4 w-4 mr-2" />
                Accident Report
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 space-y-4">
              <div>
                <div className="text-xs text-muted-foreground font-medium uppercase tracking-wider mb-1">Description</div>
                <p className="text-sm">{accident.description}</p>
              </div>
              <div className="grid grid-cols-2 gap-4 pt-4 border-t">
                <div>
                  <div className="text-xs text-muted-foreground font-medium uppercase tracking-wider mb-1">System Fraud Risk</div>
                  <Badge className={getFraudRiskColor(accident.fraudRiskScore)} variant="outline">
                    {accident.fraudRiskScore != null ? `${accident.fraudRiskScore} / 100` : "Calculating..."}
                  </Badge>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground font-medium uppercase tracking-wider mb-1">Date Reported</div>
                  <div className="text-sm font-medium">{new Date(accident.createdAt).toLocaleDateString()}</div>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3 border-b bg-muted/10">
              <CardTitle className="text-lg flex items-center">
                <ShieldAlert className="h-4 w-4 mr-2" />
                Policyholder Profile
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 space-y-4">
              <div>
                <div className="text-2xl font-bold">{accident.policyHolder.name || "N/A"}</div>
                <div className="text-sm text-muted-foreground font-mono">
                  {accident.policyHolder.policyNumber || "No Policy Number"}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4 pt-2">
                <div>
                  <div className="text-xs text-muted-foreground font-medium uppercase tracking-wider mb-1">Loyalty</div>
                  <div className="text-sm font-medium">{accident.policyHolder.loyaltyYears} Years</div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground font-medium uppercase tracking-wider mb-1">Past Claims</div>
                  <div className="text-sm font-medium">{accident.policyHolder.claimsHistoryCount}</div>
                </div>
                <div className="col-span-2">
                  <div className="text-xs text-muted-foreground font-medium uppercase tracking-wider mb-1">Personal Risk Score</div>
                  <Badge className={getFraudRiskColor(accident.policyHolder.fraudRiskScore)} variant="outline">
                    {accident.policyHolder.fraudRiskScore} / 100
                  </Badge>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right col-span-2: AI Summary */}
        <div className="md:col-span-2">
          {accident.aiSummary ? (
            <Card className="border-primary/20 bg-primary/5 h-full">
              <CardHeader className="pb-3 border-b border-primary/10">
                <CardTitle className="text-lg flex items-center text-primary">
                  <Brain className="h-4 w-4 mr-2" />
                  AI Summary
                </CardTitle>
              </CardHeader>
              <CardContent className="p-5">
                <p className="text-base leading-relaxed text-foreground/90">{accident.aiSummary}</p>
                {accident.aiTechnicalReport && (
                  <div className="mt-5 pt-5 border-t border-primary/10">
                    <h4 className="text-sm font-semibold text-primary/80 uppercase tracking-wider mb-3">Technical Detail</h4>
                    <p className="text-sm text-foreground/75 font-mono leading-relaxed whitespace-pre-wrap">
                      {accident.aiTechnicalReport}
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>
          ) : (
            <Card className="border-dashed h-full">
              <CardContent className="p-6 h-full flex flex-col items-center justify-center text-center text-muted-foreground">
                <Brain className="h-10 w-10 mb-3 opacity-20" />
                <p className="text-base font-medium">No AI summary available</p>
                <p className="text-sm mt-1">AI summary is generated during the assessment phase.</p>
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      {/* ── Full-width Audit Trail ── */}
      <Card>
        <CardHeader className="pb-3 border-b bg-muted/10">
          <CardTitle className="text-lg flex items-center">
            <Clock className="h-4 w-4 mr-2" />
            Audit Trail
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="max-h-[400px] overflow-y-auto">
            <div className="divide-y">
              {accident.events.length === 0 ? (
                <div className="p-8 text-center text-muted-foreground">No events recorded.</div>
              ) : (
                [...accident.events].map((event) => (
                  <div key={event.id} className="p-4 flex gap-4 text-sm">
                    <div className="text-xs text-muted-foreground whitespace-nowrap pt-0.5 font-mono w-36 shrink-0">
                      {new Date(event.createdAt).toLocaleString(undefined, {
                        month: "short",
                        day: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="font-medium flex items-center gap-2 flex-wrap">
                        {eventLabel(event.eventType)}
                        <Badge variant="outline" className="text-[10px] uppercase h-5">
                          {event.actorType}
                        </Badge>
                      </div>
                      {event.metadata && <EventMetadata raw={event.metadata} />}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* ── Approve / Reject dialog ── */}
      <Dialog open={!!actionDialog} onOpenChange={(open) => !open && setActionDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {actionDialog === "APPROVE" ? "Approve Claim Assessment" : "Reject Claim Assessment"}
            </DialogTitle>
          </DialogHeader>
          <div className="py-4">
            <Textarea
              placeholder="Provide a reason for this decision (optional for approval, recommended for rejection)"
              value={actionReason}
              onChange={(e) => setActionReason(e.target.value)}
              className="min-h-[100px]"
            />
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setActionDialog(null)}>
              Cancel
            </Button>
            <Button
              variant={actionDialog === "APPROVE" ? "default" : "destructive"}
              className={actionDialog === "APPROVE" ? "bg-emerald-600 hover:bg-emerald-700" : ""}
              onClick={handleAction}
              disabled={approveAccident.isPending || rejectAccident.isPending}
            >
              Confirm {actionDialog === "APPROVE" ? "Approval" : "Rejection"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Shell>
  );
}
