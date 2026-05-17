import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { Shell } from "@/components/layout/shell";
import { useListAccidents, useGetDashboardStats, useHealthCheck } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { ShieldCheck, Clock, CheckCircle2, AlertTriangle, Activity } from "lucide-react";
import { format } from "date-fns";
import { getFraudRiskColor } from "@/lib/utils-app";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent } from "@/components/ui/card";

export default function AdjusterDashboard() {
  const { data: accidents, isLoading } = useListAccidents();
  const { data: stats } = useGetDashboardStats();
  const { data: health } = useHealthCheck();
  const [filter, setFilter] = useState("ALL");

  const filteredAccidents = accidents?.filter(a => {
    if (filter === "ALL") return true;
    return a.status === filter;
  });

  return (
    <Shell role="ADJUSTER" title="Adjuster Dashboard">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Escalations & Reviews</h2>
          <p className="text-muted-foreground text-sm">Review complex claims and make final adjudications.</p>
        </div>
        <div className="flex gap-2 items-center">
          {health && (
            <Badge variant="outline" className="text-[10px] uppercase border-emerald-200 bg-emerald-50 text-emerald-700">
              <Activity className="h-3 w-3 mr-1" />
              API {health.status}
            </Badge>
          )}
        </div>
      </div>

      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
          <Card>
            <CardContent className="p-4 flex flex-col justify-center">
              <div className="text-sm font-medium text-muted-foreground mb-1">Total Accidents</div>
              <div className="text-2xl font-bold">{stats.totalAccidents}</div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4 flex flex-col justify-center">
              <div className="text-sm font-medium text-muted-foreground mb-1">Escalated</div>
              <div className="text-2xl font-bold text-destructive">{stats.escalatedCount}</div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4 flex flex-col justify-center">
              <div className="text-sm font-medium text-muted-foreground mb-1">Approved</div>
              <div className="text-2xl font-bold text-emerald-600">{stats.approvedCount}</div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4 flex flex-col justify-center">
              <div className="text-sm font-medium text-muted-foreground mb-1">Avg Risk Score</div>
              <div className="text-2xl font-bold">{Math.round(stats.avgFraudRiskScore)}</div>
            </CardContent>
          </Card>
        </div>
      )}

      <Tabs value={filter} onValueChange={setFilter} className="w-full mb-6">
        <TabsList className="bg-card border h-auto p-1">
          <TabsTrigger value="ALL" className="py-2">All Records</TabsTrigger>
          <TabsTrigger value="ESCALATED" className="py-2">
            Escalated
            {accidents && accidents.filter(a => a.status === "ESCALATED").length > 0 && (
              <Badge variant="destructive" className="ml-2 px-1.5 py-0 min-w-[20px] h-5 justify-center">
                {accidents.filter(a => a.status === "ESCALATED").length}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="WIP" className="py-2">WIP</TabsTrigger>
          <TabsTrigger value="APPROVED" className="py-2">Approved</TabsTrigger>
          <TabsTrigger value="REJECTED" className="py-2">Rejected</TabsTrigger>
        </TabsList>
      </Tabs>

      {isLoading ? (
        <div className="space-y-4">
          {[1, 2, 3].map(i => (
            <Skeleton key={i} className="h-24 w-full rounded-lg" />
          ))}
        </div>
      ) : filteredAccidents?.length === 0 ? (
        <div className="flex flex-col items-center justify-center h-64 border-2 border-dashed rounded-lg bg-muted/10">
          <ShieldCheck className="h-8 w-8 text-muted-foreground mb-4" />
          <h3 className="text-lg font-medium text-foreground">No records found</h3>
          <p className="text-sm text-muted-foreground">There are no accidents matching this filter.</p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredAccidents?.map((accident) => (
            <Link key={accident.id} to={`/adjuster/accidents/${accident.id}`}>
              <div className={`group border rounded-lg p-5 bg-card hover:border-primary/50 hover:shadow-md transition-all cursor-pointer h-full flex flex-col ${accident.status === 'ESCALATED' ? 'border-l-4 border-l-destructive' : ''}`}>
                <div className="flex justify-between items-start mb-4">
                  <div className="space-y-1">
                    <span className="font-mono text-sm font-semibold text-primary">
                      {accident.najmReference}
                    </span>
                    <div className="text-sm font-medium">
                      {accident.policyHolder.name || "Unknown Policyholder"}
                    </div>
                  </div>
                  <Badge variant={accident.status === 'WIP' ? 'outline' : accident.status === 'ESCALATED' ? 'destructive' : 'secondary'} className="uppercase text-[10px]">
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
                  <Badge className={`text-[10px] ${getFraudRiskColor(accident.fraudRiskScore)}`} variant="outline">
                    {accident.fraudRiskScore != null ? `Risk: ${accident.fraudRiskScore}` : 'Risk: N/A'}
                  </Badge>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
      
    </Shell>
  );
}
