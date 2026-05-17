import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useNavigate } from "react-router-dom";

interface EmailSample {
  id: string;
  subject: string;
  sender: string;
  content: string;
  extractedDescription: string;
  extractedNajm: string;
}

const SAMPLE_EMAILS: EmailSample[] = [
  {
    id: "1",
    subject: "Fwd: Accident Report - Rear end collision",
    sender: "traffic-reports@najm.sa",
    content: "Please find the attached accident report from Najm.\n\nAccident Details:\n- Date: 2024-05-12\n- Location: King Fahd Road, Riyadh\n- Type: Rear end collision\n- Najm Reference Number: NJM-2024-883921\n\nDriver of the first vehicle reported sudden braking by the car in front.",
    extractedDescription: "Rear end collision on King Fahd Road, Riyadh. Driver of the first vehicle reported sudden braking by the car in front.",
    extractedNajm: "NJM-2024-883921"
  },
  {
    id: "2",
    subject: "New Claim Submission - Side swipe",
    sender: "claims-intake@nexus.sa",
    content: "A new claim has been submitted via the customer portal.\n\nCustomer states: 'I was changing lanes and another car scraped the side of my vehicle. The Najm officer attended the scene.'\n\nNajm Ref: NJM-2024-551029",
    extractedDescription: "Side swipe during lane change.",
    extractedNajm: "NJM-2024-551029"
  },
  {
    id: "3",
    subject: "Urgent: Frontal impact report",
    sender: "traffic-reports@najm.sa",
    content: "Accident report details:\nReference: NJM-2024-992811\n\nDescription: Frontal impact at intersection. Airbags deployed. Vehicle requires towing.",
    extractedDescription: "Frontal impact at intersection. Airbags deployed. Vehicle requires towing.",
    extractedNajm: "NJM-2024-992811"
  }
];

export function FromEmailModal({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const navigate = useNavigate();

  const handleSelect = (email: EmailSample) => {
    onOpenChange(false);
    // Store in localStorage for the new accident form to pick up
    localStorage.setItem("prefill_description", email.extractedDescription);
    localStorage.setItem("prefill_najm", email.extractedNajm);
    navigate("/agent/accidents/new");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[600px]">
        <DialogHeader>
          <DialogTitle>Import from Email</DialogTitle>
          <DialogDescription>
            Select an email to auto-extract accident details.
          </DialogDescription>
        </DialogHeader>
        <ScrollArea className="h-[400px] mt-2 pr-4">
          <div className="space-y-4">
            {SAMPLE_EMAILS.map((email) => (
              <div key={email.id} className="border rounded-lg p-4 bg-muted/20 space-y-3">
                <div>
                  <div className="font-semibold text-sm">{email.subject}</div>
                  <div className="text-xs text-muted-foreground">From: {email.sender}</div>
                </div>
                <div className="text-sm bg-background border p-3 rounded-md font-mono whitespace-pre-wrap">
                  {email.content}
                </div>
                <Button 
                  className="w-full" 
                  variant="secondary"
                  onClick={() => handleSelect(email)}
                >
                  Use this email
                </Button>
              </div>
            ))}
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
