import { useState } from "react";
import { Link } from "react-router-dom";
import { Shell } from "@/components/layout/shell";
import { useListAccidents } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Plus, Mail, Clock, FileText, ShieldAlert } from "lucide-react";
import { format } from "date-fns";
import { getFraudRiskColor } from "@/lib/utils-app";
import { FromEmailModal } from "@/components/claims/FromEmailModal";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";

export default function AgentDashboard() {
  const { data: accidents, isLoading } = useListAccidents();
  const [emailModalOpen, setEmailModalOpen] = useState(false);
  const [showEscalated, setShowEscalated] = useState(false);

  const visibleAccidents = accidents?.filter((a) => {
    if (a.status === "WIP") return true;
    if (showEscalated && a.status === "ESCALATED") return true;
    return false;
  });

  const escalatedCount = accidents?.filter((a) => a.status === "ESCALATED").length ?? 0;
  const wipCount = accidents?.filter((a) => a.status === "WIP").length ?? 0;

  return (
    <Shell role="AGENT" title="Claims Agent Dashboard">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">My Accidents Queue</h2>
          <p className="text-muted-foreground text-sm">
            Active cases requiring your attention.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setEmailModalOpen(true)}>
            <Mail className="h-4 w-4 mr-2" />
            From Email
          </Button>
          <Button asChild>
            <Link to="/agent/accidents/new">
              <Plus className="h-4 w-4 mr-2" />
              New Accident
            </Link>
          </Button>
        </div>
      </div>

      {/* Status filter bar */}
      <div className="flex items-center gap-3 mb-6 p-3 bg-muted/30 rounded-lg border">
        <span className="text-sm font-medium text-muted-foreground">Showing:</span>

        <Badge variant="default" className="gap-1.5">
          <span className="w-2 h-2 rounded-full bg-primary-foreground/70 inline-block" />
          WIP &nbsp;<span className="font-mono opacity-70">{wipCount}</span>
        </Badge>

        <button
          onClick={() => setShowEscalated((v) => !v)}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border transition-colors ${
            showEscalated
              ? "bg-destructive text-destructive-foreground border-destructive"
              : "bg-background text-muted-foreground border-border hover:border-destructive/50 hover:text-destructive"
          }`}
        >
          <ShieldAlert className="w-3 h-3" />
          Escalated &nbsp;{escalatedCount > 0 && (
            <span className="font-mono opacity-70">{escalatedCount}</span>
          )}
        </button>

        <span className="text-xs text-muted-foreground ml-auto">
          Approved and rejected cases are handled by adjusters.
        </span>
      </div>

      {isLoading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-24 w-full rounded-lg" />
          ))}
        </div>
      ) : visibleAccidents?.length === 0 ? (
        <div className="flex flex-col items-center justify-center h-64 border-2 border-dashed rounded-lg bg-muted/10">
          <FileText className="h-8 w-8 text-muted-foreground mb-4" />
          <h3 className="text-lg font-medium text-foreground">
            {wipCount === 0 && escalatedCount === 0
              ? "No active accidents"
              : "No accidents in this filter"}
          </h3>
          <p className="text-sm text-muted-foreground">
            {wipCount === 0
              ? "Get started by creating a new accident report."
              : showEscalated
              ? "No escalated accidents at this time."
              : "Toggle 'Escalated' above to see escalated cases."}
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {visibleAccidents?.map((accident) => (
            <Link key={accident.id} to={`/agent/accidents/${accident.id}`}>
              <div className="group border rounded-lg p-5 bg-card hover:border-primary/50 hover:shadow-md transition-all cursor-pointer h-full flex flex-col">
                <div className="flex justify-between items-start mb-4">
                  <div className="space-y-1">
                    <span className="font-mono text-sm font-semibold text-primary">
                      {accident.najmReference}
                    </span>
                    <div className="text-sm font-medium">
                      {accident.policyHolder.name || "Unknown Policyholder"}
                    </div>
                  </div>
                  <Badge
                    variant={accident.status === "ESCALATED" ? "destructive" : "outline"}
                    className="uppercase text-[10px]"
                  >
                    {accident.status}
                  </Badge>
                </div>

                <p className="text-sm text-muted-foreground line-clamp-2 mb-4 flex-1">
                  {accident.description}
                </p>

                <div className="flex items-center justify-between pt-4 border-t mt-auto">
                  <div className="flex items-center text-xs text-muted-foreground">
                    <Clock className="h-3.5 w-3.5 mr-1" />
                    {format(new Date(accident.createdAt), "MMM d, yyyy")}
                  </div>
                  <Badge
                    className={`text-[10px] ${getFraudRiskColor(accident.fraudRiskScore)}`}
                    variant="outline"
                  >
                    {accident.fraudRiskScore != null
                      ? `Risk: ${accident.fraudRiskScore}`
                      : "Risk: N/A"}
                  </Badge>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}

      <FromEmailModal open={emailModalOpen} onOpenChange={setEmailModalOpen} />
    </Shell>
  );
}
