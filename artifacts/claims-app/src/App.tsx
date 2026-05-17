import { BrowserRouter, Routes, Route } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";

import Landing from "@/pages/landing";
import AgentDashboard from "@/pages/agent/dashboard";
import NewAccident from "@/pages/agent/new-accident";
import AgentAccidentDetail from "@/pages/agent/accident-detail";
import AdjusterDashboard from "@/pages/adjuster/dashboard";
import AdjusterAccidentDetail from "@/pages/adjuster/accident-detail";
import AuditLog from "@/pages/audit-log";
import NotFound from "@/pages/not-found";

const queryClient = new QueryClient();

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/agent" element={<AgentDashboard />} />
            <Route path="/agent/accidents/new" element={<NewAccident />} />
            <Route path="/agent/accidents/:id" element={<AgentAccidentDetail />} />
            <Route path="/adjuster" element={<AdjusterDashboard />} />
            <Route path="/adjuster/accidents/:id" element={<AdjusterAccidentDetail />} />
            <Route path="/audit" element={<AuditLog />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
