import { useState, useRef } from "react";
import { useParams, Link } from "react-router-dom";
import { Shell } from "@/components/layout/shell";
import { 
  useGetAccident, 
  getGetAccidentQueryKey,
  useAssessAccident,
  useEscalateAccident,
  useUploadAccidentImage
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { ArrowLeft, UploadCloud, Brain, AlertTriangle, ShieldAlert, FileText, CheckCircle2, XCircle } from "lucide-react";
import { formatCurrency, getFraudRiskColor } from "@/lib/utils-app";
import { ImageViewer } from "@/components/claims/image-viewer";
import { ClaimCard } from "@/components/claims/claim-card";
import { RunningTotals } from "@/components/claims/running-totals";

export default function AgentAccidentDetail() {
  const params = useParams<{ id: string }>();
  const id = parseInt(params.id || "0", 10);
  const { data: accident, isLoading, error } = useGetAccident(id, { 
    query: { 
      enabled: !!id, 
      queryKey: getGetAccidentQueryKey(id),
      refetchInterval: (query) => {
        const data = query.state.data;
        if (!data) return false;
        const hasPending = data.uploadedImages?.some(img => img.validationStatus === "PENDING");
        return hasPending ? 2000 : false;
      }
    } 
  });
  
  const [hoveredClaimId, setHoveredClaimId] = useState<number | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  const assessAccident = useAssessAccident();
  const escalateAccident = useEscalateAccident();
  const uploadImage = useUploadAccidentImage();

  if (error) {
    return (
      <Shell role="AGENT">
        <div className="flex flex-col items-center justify-center h-[50vh]">
          <AlertTriangle className="h-10 w-10 text-destructive mb-4" />
          <h2 className="text-xl font-bold">Error loading accident</h2>
          <p className="text-muted-foreground">The accident report could not be found.</p>
          <Button variant="outline" className="mt-4" asChild>
            <Link to="/agent">Return to Dashboard</Link>
          </Button>
        </div>
      </Shell>
    );
  }

  if (isLoading || !accident) {
    return (
      <Shell role="AGENT">
        <div className="space-y-6">
          <Skeleton className="h-10 w-1/3" />
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-6">
              <Skeleton className="h-[400px] w-full" />
              <Skeleton className="h-64 w-full" />
            </div>
            <div className="space-y-6">
              <Skeleton className="h-48 w-full" />
              <Skeleton className="h-48 w-full" />
            </div>
          </div>
        </div>
      </Shell>
    );
  }

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    
    const files = Array.from(e.target.files).slice(0, 3);
    if (accident.uploadedImages.length + files.length > 3) {
      toast({
        title: "Limit exceeded",
        description: "Maximum 3 images allowed per accident.",
        variant: "destructive"
      });
      return;
    }

    setUploading(true);
    
    try {
      for (const file of files) {
        await uploadImage.mutateAsync({ id, data: { image: file } });
      }
      
      queryClient.invalidateQueries({ queryKey: getGetAccidentQueryKey(id) });
      toast({ title: "Success", description: "Images uploaded successfully." });
    } catch (err) {
      toast({
        title: "Upload failed",
        description: "There was an error uploading the images.",
        variant: "destructive"
      });
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleAssess = () => {
    assessAccident.mutate({
      id,
      data: { actorType: "AGENT" }
    }, {
      onSuccess: () => {
        toast({ title: "Assessment Complete", description: "AI analysis finished successfully." });
        queryClient.invalidateQueries({ queryKey: getGetAccidentQueryKey(id) });
      },
      onError: () => {
        toast({ title: "Assessment Failed", description: "Could not complete AI analysis.", variant: "destructive" });
      }
    });
  };

  const handleEscalate = () => {
    escalateAccident.mutate({
      id,
      data: { actorType: "AGENT" }
    }, {
      onSuccess: () => {
        toast({ title: "Escalated", description: "Accident escalated to Senior Adjuster." });
        queryClient.invalidateQueries({ queryKey: getGetAccidentQueryKey(id) });
      }
    });
  };

  const hasImages = accident.uploadedImages.length > 0;
  const hasValidImages = accident.uploadedImages.some(img => img.validationStatus === "VALID");
  const hasPendingImages = accident.uploadedImages.some(img => img.validationStatus === "PENDING");
  const canAssess = hasValidImages && !hasPendingImages && accident.status === "WIP";
  const hasClaims = accident.damageClaims.length > 0;

  return (
    <Shell role="AGENT" title={`Accident ${accident.najmReference}`}>
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Button variant="ghost" size="sm" asChild className="mb-2 -ml-2 text-muted-foreground">
            <Link to="/agent">
              <ArrowLeft className="h-4 w-4 mr-1" /> Back
            </Link>
          </Button>
          <div className="flex items-center gap-3">
            <h2 className="text-2xl font-bold tracking-tight">{accident.najmReference}</h2>
            <Badge variant={accident.status === 'WIP' ? 'outline' : 'secondary'} className="uppercase">
              {accident.status}
            </Badge>
          </div>
        </div>
        <div className="flex gap-2">
          {hasClaims && accident.status === "WIP" && (
            <Button variant="destructive" className="hover-elevate" onClick={handleEscalate} disabled={escalateAccident.isPending}>
              <ShieldAlert className="h-4 w-4 mr-2" />
              Escalate to Adjuster
            </Button>
          )}
        </div>
      </div>

      {/* ── Full-width Damage Assessment ── */}
      <Card className="mb-6">
        <CardHeader className="pb-3 border-b bg-muted/10">
          <div className="flex justify-between items-center">
            <CardTitle className="text-lg">Damage Assessment</CardTitle>
            <div className="flex items-center gap-2">
              {hasPendingImages && (
                <span className="text-xs text-muted-foreground animate-pulse">Validating images…</span>
              )}
              {canAssess && (
                <Button onClick={handleAssess} disabled={assessAccident.isPending} className="hover-elevate shadow-sm">
                  {assessAccident.isPending ? "Analyzing..." : (
                    <>
                      <Brain className="h-4 w-4 mr-2" />
                      {hasClaims ? "Re-run Assessment" : "Run AI Assessment"}
                    </>
                  )}
                </Button>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="grid md:grid-cols-2">
            {/* Left: image viewer + upload + status */}
            <div className="p-4 border-r bg-black/5">
              <ImageViewer
                images={accident.uploadedImages}
                claims={accident.damageClaims}
                hoveredClaimId={hoveredClaimId}
              />

              {accident.status === "WIP" && accident.uploadedImages.length < 3 && (
                <div className="mt-4">
                  <input
                    type="file"
                    accept="image/jpeg, image/png"
                    multiple
                    className="hidden"
                    ref={fileInputRef}
                    onChange={handleFileUpload}
                  />
                  <Button
                    variant="outline"
                    className="w-full border-dashed"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploading}
                  >
                    <UploadCloud className="h-4 w-4 mr-2" />
                    {uploading ? "Uploading..." : `Upload Images (${accident.uploadedImages.length}/3)`}
                  </Button>
                </div>
              )}

              {accident.uploadedImages.length > 0 && (
                <div className="mt-4 space-y-2">
                  <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Image Status</h4>
                  {accident.uploadedImages.map((img, i) => (
                    <div key={img.id} className="flex items-center justify-between text-xs p-2 border rounded bg-background">
                      <span className="truncate mr-2">Image {i + 1}</span>
                      <Badge variant="outline" className={`
                        ${img.validationStatus === 'VALID' ? 'text-emerald-600 border-emerald-200 bg-emerald-50' : ''}
                        ${img.validationStatus === 'INVALID' ? 'text-destructive border-destructive/30 bg-destructive/10' : ''}
                      `}>
                        {img.validationStatus === 'VALID' && <CheckCircle2 className="w-3 h-3 mr-1" />}
                        {img.validationStatus === 'INVALID' && <XCircle className="w-3 h-3 mr-1" />}
                        {img.validationStatus}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Right: claims list */}
            <div className="p-4 bg-background">
              {!hasClaims ? (
                <div className="h-full flex flex-col items-center justify-center text-center p-6 text-muted-foreground">
                  <Brain className="h-12 w-12 mb-4 opacity-20" />
                  <p>No claims assessed yet.</p>
                  {hasImages ? (
                    <p className="text-sm mt-2">Run AI Assessment to detect damage.</p>
                  ) : (
                    <p className="text-sm mt-2">Upload images to begin assessment.</p>
                  )}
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
                          actorType="AGENT"
                          onHover={setHoveredClaimId}
                          readOnly={accident.status !== "WIP"}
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
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">

        {/* Left column: Accident Report + Policyholder stacked */}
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
                Policyholder
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 space-y-4">
              <div>
                <div className="text-2xl font-bold">{accident.policyHolder.name || "N/A"}</div>
                <div className="text-sm text-muted-foreground font-mono">{accident.policyHolder.policyNumber || "No Policy Number"}</div>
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

        {/* Right column spans 2: AI Summary */}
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
                    <p className="text-sm text-foreground/75 font-mono leading-relaxed whitespace-pre-wrap">{accident.aiTechnicalReport}</p>
                  </div>
                )}
              </CardContent>
            </Card>
          ) : (
            <Card className="border-dashed h-full">
              <CardContent className="p-6 h-full flex flex-col items-center justify-center text-center text-muted-foreground">
                <Brain className="h-10 w-10 mb-3 opacity-20" />
                <p className="text-base font-medium">No AI summary yet</p>
                <p className="text-sm mt-1">Run AI Assessment above to generate a full damage summary.</p>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </Shell>
  );
}
