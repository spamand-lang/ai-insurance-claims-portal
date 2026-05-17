import { useListEvents } from "@workspace/api-client-react";
import { Shell } from "@/components/layout/shell";
import { Skeleton } from "@/components/ui/skeleton";
import { format } from "date-fns";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";

export default function AuditLog() {
  const { data: events, isLoading } = useListEvents();

  return (
    <Shell role="ADJUSTER" title="System Audit Log">
      <div className="mb-6">
        <h2 className="text-2xl font-bold tracking-tight">Audit Trail</h2>
        <p className="text-muted-foreground text-sm">Chronological log of all system events.</p>
      </div>

      <div className="border rounded-lg bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Timestamp</TableHead>
              <TableHead>Accident ID</TableHead>
              <TableHead>Actor</TableHead>
              <TableHead>Event Type</TableHead>
              <TableHead>Metadata</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <TableRow key={i}>
                  <TableCell><Skeleton className="h-4 w-24" /></TableCell>
                  <TableCell><Skeleton className="h-4 w-12" /></TableCell>
                  <TableCell><Skeleton className="h-4 w-20" /></TableCell>
                  <TableCell><Skeleton className="h-4 w-32" /></TableCell>
                  <TableCell><Skeleton className="h-4 w-full max-w-xs" /></TableCell>
                </TableRow>
              ))
            ) : events?.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="text-center py-8 text-muted-foreground">
                  No events recorded.
                </TableCell>
              </TableRow>
            ) : (
              events?.map(event => (
                <TableRow key={event.id}>
                  <TableCell className="whitespace-nowrap text-xs">
                    {format(new Date(event.createdAt), "MMM d, yyyy HH:mm:ss")}
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    {event.accidentId ? `#${event.accidentId}` : '-'}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className="text-[10px]">
                      {event.actorType}
                    </Badge>
                  </TableCell>
                  <TableCell className="font-medium text-xs">
                    {event.eventType}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground max-w-md truncate" title={event.metadata || ""}>
                    {event.metadata || "-"}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </Shell>
  );
}
