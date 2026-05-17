import { DamageClaim } from "@workspace/api-client-react";
import { formatCurrency } from "@/lib/utils-app";
import { Card, CardContent } from "@/components/ui/card";
import { Calculator } from "lucide-react";

export function RunningTotals({ claims }: { claims: DamageClaim[] }) {
  const acceptedClaims = claims.filter((c) => c.accepted === true);
  const count = acceptedClaims.length;

  const totalBaseMin = acceptedClaims.reduce((sum, c) => sum + (c.baseCostMin || 0), 0);
  const totalBaseMax = acceptedClaims.reduce((sum, c) => sum + (c.baseCostMax || 0), 0);

  const totalVatMin = totalBaseMin * 0.15;
  const totalVatMax = totalBaseMax * 0.15;

  const grandTotalMin = totalBaseMin + totalVatMin;
  const grandTotalMax = totalBaseMax + totalVatMax;

  const fmtRange = (min: number, max: number) =>
    min === max ? formatCurrency(min) : `${formatCurrency(min)} – ${formatCurrency(max)}`;

  return (
    <Card className="bg-primary/5 border-primary/20 mt-4">
      <CardContent className="p-4">
        <div className="flex items-center gap-2 mb-4 text-primary font-medium">
          <Calculator className="w-5 h-5" />
          <h3>Approved Assessment Totals</h3>
        </div>

        <div className="space-y-2 text-sm font-mono">
          <div className="flex justify-between">
            <span className="text-muted-foreground">Accepted Items:</span>
            <span>
              {count} / {claims.length}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Est. Base Cost:</span>
            <span>{fmtRange(totalBaseMin, totalBaseMax)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">VAT (15%):</span>
            <span>{fmtRange(totalVatMin, totalVatMax)}</span>
          </div>
          <div className="flex justify-between font-bold text-base pt-2 border-t border-primary/20 mt-2">
            <span>Grand Total:</span>
            <span>{fmtRange(grandTotalMin, grandTotalMax)}</span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
