import { useState, useEffect } from "react";
import { useNavigate, Link } from "react-router-dom";
import { Shell } from "@/components/layout/shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { useCreateAccident } from "@workspace/api-client-react";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FileText, Save, ArrowLeft } from "lucide-react";

export default function NewAccident() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const createAccident = useCreateAccident();

  const [description, setDescription] = useState("");
  const [najmReference, setNajmReference] = useState("");
  const [policyHolderName, setPolicyHolderName] = useState("");
  const [policyHolderNumber, setPolicyHolderNumber] = useState("");

  useEffect(() => {
    const prefillDesc = localStorage.getItem("prefill_description");
    const prefillNajm = localStorage.getItem("prefill_najm");
    if (prefillDesc) {
      setDescription(prefillDesc);
      localStorage.removeItem("prefill_description");
    }
    if (prefillNajm) {
      setNajmReference(prefillNajm);
      localStorage.removeItem("prefill_najm");
    }
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!description || !najmReference) {
      toast({
        title: "Validation Error",
        description: "Description and Najm Reference are required.",
        variant: "destructive"
      });
      return;
    }

    createAccident.mutate({
      data: {
        description,
        najmReference,
        policyHolderName: policyHolderName || undefined,
        policyHolderNumber: policyHolderNumber || undefined,
      }
    }, {
      onSuccess: (data) => {
        toast({
          title: "Accident created",
          description: `Successfully created accident ${data.najmReference}`
        });
        navigate(`/agent/accidents/${data.id}`);
      },
      onError: () => {
        toast({
          title: "Error",
          description: "Failed to create accident",
          variant: "destructive"
        });
      }
    });
  };

  return (
    <Shell role="AGENT" title="New Accident Report">
      <div className="max-w-2xl mx-auto">
        <div className="mb-6">
          <Button variant="ghost" size="sm" asChild className="mb-4">
            <Link to="/agent">
              <ArrowLeft className="h-4 w-4 mr-2" />
              Back to Dashboard
            </Link>
          </Button>
          <h2 className="text-2xl font-bold tracking-tight">Create Accident Report</h2>
          <p className="text-muted-foreground text-sm">Enter the details of the new accident claim.</p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5 text-primary" />
              Accident Details
            </CardTitle>
            <CardDescription>
              Provide the initial information from Najm or the customer.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="najm">Najm Reference Number <span className="text-destructive">*</span></Label>
                <Input 
                  id="najm" 
                  placeholder="e.g. NJM-2024-XXXXXX" 
                  value={najmReference}
                  onChange={e => setNajmReference(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="description">Accident Description <span className="text-destructive">*</span></Label>
                <Textarea 
                  id="description" 
                  placeholder="Detailed description of the incident..." 
                  className="min-h-[120px]"
                  value={description}
                  onChange={e => setDescription(e.target.value)}
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="phName">Policyholder Name</Label>
                  <Input 
                    id="phName" 
                    placeholder="Optional" 
                    value={policyHolderName}
                    onChange={e => setPolicyHolderName(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="phNumber">Policy Number</Label>
                  <Input 
                    id="phNumber" 
                    placeholder="Optional" 
                    value={policyHolderNumber}
                    onChange={e => setPolicyHolderNumber(e.target.value)}
                  />
                </div>
              </div>

              <div className="pt-4 flex justify-end">
                <Button type="submit" disabled={createAccident.isPending} className="hover-elevate">
                  {createAccident.isPending ? "Creating..." : (
                    <>
                      <Save className="h-4 w-4 mr-2" />
                      Create Record
                    </>
                  )}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </Shell>
  );
}
