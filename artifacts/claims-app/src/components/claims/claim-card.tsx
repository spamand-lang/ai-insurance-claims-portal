import { DamageClaim, TaxonomyEntry, useUpdateDamageClaim, useListClaimsTaxonomy, getGetAccidentQueryKey } from "@workspace/api-client-react";
import { useState } from "react";
import { formatCurrency } from "@/lib/utils-app";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { ThumbsUp, ThumbsDown, ChevronDown, ChevronUp, AlertCircle, History, Pencil, ChevronsUpDown, Check } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";

interface ClaimCardProps {
  claim: DamageClaim;
  accidentId: number;
  index: number;
  actorType: "AGENT" | "ADJUSTER";
  onHover: (id: number | null) => void;
  readOnly: boolean;
}

export function ClaimCard({ claim, accidentId, index, actorType, onHover, readOnly }: ClaimCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editReason, setEditReason] = useState(claim.editReason || "");
  const [baseCostMin, setBaseCostMin] = useState<number | "">(claim.baseCostMin || "");
  const [baseCostMax, setBaseCostMax] = useState<number | "">(claim.baseCostMax || "");
  const [selectedClaimName, setSelectedClaimName] = useState<string>(claim.claimName);
  const [selectedCategory, setSelectedCategory] = useState<string>(claim.category || "");
  const [typeOpen, setTypeOpen] = useState(false);

  const updateClaim = useUpdateDamageClaim();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { data: taxonomy = [] } = useListClaimsTaxonomy();

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: getGetAccidentQueryKey(accidentId) });

  const handleAccept = (e: React.MouseEvent) => {
    e.stopPropagation();
    updateClaim.mutate(
      { id: claim.id, data: { accepted: true, actorType } },
      { onSuccess: invalidate }
    );
  };

  const handleReject = (e: React.MouseEvent) => {
    e.stopPropagation();
    updateClaim.mutate(
      { id: claim.id, data: { accepted: false, actorType } },
      { onSuccess: invalidate }
    );
  };

  const handleEditClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedClaimName(claim.claimName);
    setSelectedCategory(claim.category || "");
    setBaseCostMin(claim.baseCostMin || "");
    setBaseCostMax(claim.baseCostMax || "");
    setEditReason(claim.editReason || "");
    setEditing(true);
  };

  const handleTaxonomySelect = (entry: TaxonomyEntry) => {
    setSelectedClaimName(entry.damageName);
    setSelectedCategory(entry.category);
    // Auto-fill cost range from taxonomy estimate if available
    if (entry.estimatedCostSar) {
      const parts = entry.estimatedCostSar.split("-").map((s) => parseInt(s.trim(), 10));
      if (parts.length === 2 && !isNaN(parts[0]) && !isNaN(parts[1])) {
        setBaseCostMin(parts[0]);
        setBaseCostMax(parts[1]);
      }
    }
    setTypeOpen(false);
  };

  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nameChanged = selectedClaimName !== claim.claimName;
    const categoryChanged = selectedCategory !== (claim.category || "");
    const costChanged = baseCostMin !== (claim.baseCostMin || "") || baseCostMax !== (claim.baseCostMax || "");

    if ((costChanged) && !editReason.trim()) {
      toast({ title: "Required", description: "Edit reason is required when changing costs.", variant: "destructive" });
      return;
    }
    if (!editReason.trim() && (nameChanged || categoryChanged || costChanged)) {
      toast({ title: "Required", description: "Edit reason is required.", variant: "destructive" });
      return;
    }

    updateClaim.mutate(
      {
        id: claim.id,
        data: {
          editReason: editReason.trim() || undefined,
          baseCostMin: baseCostMin !== "" ? Number(baseCostMin) : undefined,
          baseCostMax: baseCostMax !== "" ? Number(baseCostMax) : undefined,
          claimName: nameChanged ? selectedClaimName : undefined,
          category: categoryChanged ? selectedCategory : undefined,
          actorType,
        },
      },
      {
        onSuccess: () => {
          toast({ title: "Saved", description: "Claim updated." });
          invalidate();
          setEditing(false);
        },
      }
    );
  };

  // Group taxonomy by category for the dropdown
  const grouped = taxonomy.reduce<Record<string, TaxonomyEntry[]>>((acc, entry) => {
    if (!acc[entry.category]) acc[entry.category] = [];
    acc[entry.category].push(entry);
    return acc;
  }, {});

  const needsReview = claim.confidence < 80;
  const isAccepted = claim.accepted === true;
  const isRejected = claim.accepted === false;

  let borderColor = "border-border";
  if (needsReview) borderColor = "border-amber-500/50";
  if (isAccepted) borderColor = "border-primary/50 bg-primary/5";
  if (isRejected) borderColor = "border-destructive/50 bg-destructive/5";

  return (
    <div
      className={`border rounded-lg overflow-hidden transition-all duration-200 ${borderColor}`}
      onMouseEnter={() => onHover(claim.id)}
      onMouseLeave={() => onHover(null)}
    >
      {/* ── Collapsed header ── */}
      <div className="p-3 flex items-start gap-2">
        <div
          className="flex items-start gap-2 flex-1 cursor-pointer"
          onClick={() => setExpanded(!expanded)}
        >
          <div className="font-mono text-sm font-bold w-6 shrink-0 text-muted-foreground mt-0.5">
            #{index + 1}
          </div>

          <div className="flex-1 min-w-0 space-y-1">
            <div className="font-medium leading-snug">{claim.claimName}</div>

            <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
              <span>{claim.severity}</span>
              <span>•</span>
              {claim.category && (
                <>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-muted font-medium">{claim.category}</span>
                  <span>•</span>
                </>
              )}
              <Badge
                variant="secondary"
                className={`text-[10px] font-mono ${
                  needsReview
                    ? "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400"
                    : "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"
                }`}
              >
                {claim.confidence}% Conf.
              </Badge>
              {needsReview && (
                <span className="text-red-600 flex items-center text-[10px]">
                  <AlertCircle className="w-3 h-3 mr-0.5" /> Review Req.
                </span>
              )}
            </div>

            {(() => {
              const history: Array<{
                oldBaseCostMin?: number | null;
                oldBaseCostMax?: number | null;
              }> = (() => {
                try { return JSON.parse(claim.editHistory ?? "[]"); } catch { return []; }
              })();
              const originalEntry = claim.manuallyEdited && history.length > 0
                ? history[history.length - 1]
                : null;
              const VAT = 1.15;
              const origMin = originalEntry?.oldBaseCostMin != null
                ? originalEntry.oldBaseCostMin * VAT
                : null;
              const origMax = originalEntry?.oldBaseCostMax != null
                ? originalEntry.oldBaseCostMax * VAT
                : null;
              const hasChanged = origMin != null &&
                (Math.round(origMin) !== (claim.vatCostMin || 0) ||
                 Math.round(origMax ?? 0) !== (claim.vatCostMax || 0));
              return (
                <div className="space-y-0.5">
                  {hasChanged && origMin != null && origMax != null && (
                    <div className="text-xs line-through text-muted-foreground/60 font-mono">
                      {formatCurrency(Math.round(origMin))} – {formatCurrency(Math.round(origMax))}
                      <span className="ml-1 text-[10px]">VAT incl.</span>
                    </div>
                  )}
                  <div className="text-sm font-bold text-foreground/90 flex items-center gap-1.5">
                    {hasChanged && <span className="text-muted-foreground text-xs">→</span>}
                    <span>
                      {formatCurrency(claim.vatCostMin || 0)} – {formatCurrency(claim.vatCostMax || 0)}
                      <span className="text-[10px] font-normal text-muted-foreground ml-1">VAT incl.</span>
                    </span>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0 mt-0.5">
          {!readOnly && (
            <>
              <button
                onClick={handleAccept}
                disabled={updateClaim.isPending}
                title="Accept claim"
                className={`p-1.5 rounded-md transition-colors ${
                  isAccepted
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-primary hover:bg-primary/10"
                }`}
              >
                <ThumbsUp className="w-4 h-4" />
              </button>
              <button
                onClick={handleReject}
                disabled={updateClaim.isPending}
                title="Reject claim"
                className={`p-1.5 rounded-md transition-colors ${
                  isRejected
                    ? "bg-destructive text-destructive-foreground"
                    : "text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                }`}
              >
                <ThumbsDown className="w-4 h-4" />
              </button>
              <button
                onClick={handleEditClick}
                disabled={updateClaim.isPending}
                title="Edit claim"
                className={`p-1.5 rounded-md transition-colors ${
                  editing
                    ? "bg-muted text-foreground"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted"
                }`}
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
            </>
          )}
          <div className="cursor-pointer p-1" onClick={() => setExpanded(!expanded)}>
            {expanded ? (
              <ChevronUp className="w-4 h-4 text-muted-foreground" />
            ) : (
              <ChevronDown className="w-4 h-4 text-muted-foreground" />
            )}
          </div>
        </div>
      </div>

      {/* ── Inline edit form ── */}
      {editing && !readOnly && (
        <div className="border-t px-3 pb-3">
          <form onSubmit={handleEditSubmit} className="mt-3 space-y-3 bg-muted/20 p-3 rounded border">

            {/* Claim type combobox */}
            <div>
              <Label className="text-xs mb-1 block">Claim Type</Label>
              <Popover open={typeOpen} onOpenChange={setTypeOpen}>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    className="w-full flex items-center justify-between h-8 rounded border border-input bg-background px-3 text-xs text-left hover:bg-muted/40 transition-colors"
                  >
                    <span className={selectedClaimName ? "text-foreground" : "text-muted-foreground"}>
                      {selectedClaimName
                        ? <><span className="font-medium">{selectedClaimName}</span>{selectedCategory && <span className="text-muted-foreground ml-1">· {selectedCategory}</span>}</>
                        : "Select claim type…"
                      }
                    </span>
                    <ChevronsUpDown className="h-3 w-3 text-muted-foreground ml-2 shrink-0" />
                  </button>
                </PopoverTrigger>
                <PopoverContent className="w-[420px] p-0" align="start">
                  <Command>
                    <CommandInput placeholder="Search damage types…" className="h-9 text-xs" />
                    <CommandList className="max-h-64">
                      <CommandEmpty className="py-4 text-xs text-center text-muted-foreground">
                        No matching damage types.
                      </CommandEmpty>
                      {Object.entries(grouped).sort(([a], [b]) => a.localeCompare(b)).map(([cat, entries]) => (
                        <CommandGroup key={cat} heading={cat}>
                          {entries.map((entry) => (
                            <CommandItem
                              key={entry.id}
                              value={`${entry.damageName} ${entry.category} ${entry.severity}`}
                              onSelect={() => handleTaxonomySelect(entry)}
                              className="text-xs cursor-pointer"
                            >
                              <Check
                                className={`h-3 w-3 mr-2 shrink-0 ${
                                  selectedClaimName === entry.damageName && selectedCategory === entry.category
                                    ? "opacity-100 text-primary"
                                    : "opacity-0"
                                }`}
                              />
                              <span className="flex-1">{entry.damageName}</span>
                              <span className="text-muted-foreground ml-2 text-[10px]">{entry.severity}</span>
                              {entry.estimatedCostSar && (
                                <span className="text-muted-foreground ml-2 font-mono text-[10px]">
                                  SAR {entry.estimatedCostSar}
                                </span>
                              )}
                            </CommandItem>
                          ))}
                        </CommandGroup>
                      ))}
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
            </div>

            {/* Cost overrides */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor={`min-${claim.id}`} className="text-xs">Min Base Cost (SAR)</Label>
                <Input
                  id={`min-${claim.id}`}
                  type="number"
                  value={baseCostMin}
                  onChange={(e) => setBaseCostMin(e.target.value === "" ? "" : Number(e.target.value))}
                  className="h-8 text-xs mt-1"
                  placeholder="SAR"
                />
              </div>
              <div>
                <Label htmlFor={`max-${claim.id}`} className="text-xs">Max Base Cost (SAR)</Label>
                <Input
                  id={`max-${claim.id}`}
                  type="number"
                  value={baseCostMax}
                  onChange={(e) => setBaseCostMax(e.target.value === "" ? "" : Number(e.target.value))}
                  className="h-8 text-xs mt-1"
                  placeholder="SAR"
                />
              </div>
            </div>

            {/* Edit reason */}
            <div>
              <Label htmlFor={`reason-${claim.id}`} className="text-xs">
                Reason for Edit <span className="text-destructive">*</span>
              </Label>
              <Textarea
                id={`reason-${claim.id}`}
                value={editReason}
                onChange={(e) => setEditReason(e.target.value)}
                placeholder="Why are these values being adjusted?"
                className="min-h-[52px] text-xs mt-1"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <Button type="button" variant="ghost" size="sm" onClick={() => setEditing(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={updateClaim.isPending}>
                Save Changes
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* ── Expanded technical details ── */}
      {expanded && (
        <div className="p-4 border-t bg-card/50 text-sm space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <div className="font-medium text-xs text-muted-foreground uppercase tracking-wider mb-1">
                AI Technical Summary
              </div>
              <p>{claim.technicalSummary || "N/A"}</p>
              {claim.recallPercentage != null && (
                <div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
                  <span className="font-medium uppercase tracking-wider">Detection Recall:</span>
                  <span
                    className={`font-mono font-bold ${
                      claim.recallPercentage >= 80 ? "text-green-600" : "text-amber-600"
                    }`}
                  >
                    {claim.recallPercentage}%
                  </span>
                  <span className="text-muted-foreground/60">
                    — how reliably this damage type is detected from images
                  </span>
                </div>
              )}
            </div>
            <div>
              <div className="font-medium text-xs text-muted-foreground uppercase tracking-wider mb-1">
                Financial Analysis
              </div>
              <div className="space-y-1 font-mono text-xs">
                <div className="flex justify-between">
                  <span>Base Cost:</span>
                  <span>
                    {formatCurrency(claim.baseCostMin || 0)} – {formatCurrency(claim.baseCostMax || 0)}
                  </span>
                </div>
                <div className="flex justify-between text-muted-foreground">
                  <span>VAT (15%):</span>
                  <span>
                    +{formatCurrency((claim.vatCostMin || 0) - (claim.baseCostMin || 0))} –{" "}
                    {formatCurrency((claim.vatCostMax || 0) - (claim.baseCostMax || 0))}
                  </span>
                </div>
                <div className="flex justify-between font-bold pt-1 border-t">
                  <span>Total:</span>
                  <span>
                    {formatCurrency(claim.vatCostMin || 0)} – {formatCurrency(claim.vatCostMax || 0)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="pt-2">
            <div className="font-medium text-xs text-muted-foreground uppercase tracking-wider mb-1">
              Technical Analysis
            </div>
            <p className="text-xs">{claim.technicalAnalysis || "N/A"}</p>
          </div>

          {claim.editHistory && JSON.parse(claim.editHistory).length > 0 && (
            <div className="bg-muted/30 p-3 rounded-md mt-2">
              <div className="font-medium text-xs text-muted-foreground uppercase tracking-wider mb-2 flex items-center">
                <History className="w-3 h-3 mr-1" /> Edit History
              </div>
              <div className="text-xs space-y-2 font-mono">
                {JSON.parse(claim.editHistory).map(
                  (edit: { actorType?: string; actor?: string; reason: string }, i: number) => (
                    <div key={i} className="border-l-2 pl-2 border-border">
                      <span className="text-primary">{edit.actorType ?? edit.actor ?? "SYSTEM"}</span>:{" "}
                      {edit.reason}
                    </div>
                  )
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
