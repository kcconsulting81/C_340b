import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import Index from "./pages/Index";
import DashboardLayout from "@/pages/modules/DashboardLayout";
import NotFound from "./pages/NotFound";
import AdminSettings from "./pages/AdminSettings";
// Workspace pages
import ComplianceAudits from "@/pages/workspaces/ComplianceAudits";
import SitesEligibility from "@/pages/workspaces/SitesEligibility";
import PharmacyNetwork from "@/pages/workspaces/PharmacyNetwork";
import FinanceContractsWs from "@/pages/workspaces/FinanceContractsWs";
import PolicyCenter from "@/pages/workspaces/PolicyCenter";
import DataOps from "@/pages/workspaces/DataOps.tsx"; // Data Ops workspace
import DshToRrcImpact from "@/pages/modules/DshToRrcImpact";
// Update the import path if the file exists as 'PredictiveModeling.tsx' or correct the casing/location
import PredictiveModeling from "@/pages/PredictiveModeling";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<DashboardLayout />} />
          {/* Legacy module deep links -> workspace redirects */}
          <Route path="/admin" element={<AdminSettings />} />
          {/* Redirect legacy module routes to workspace tabs */}
          <Route path="/modules/audit" element={<Navigate to="/workspace/compliance#validate" replace />} />
          <Route path="/modules/billing-rules" element={<Navigate to="/workspace/compliance#rules" replace />} />
          <Route path="/modules/crystal-ball" element={<Navigate to="/workspace/compliance#trends" replace />} />
          <Route path="/modules/predictive-compliance" element={<Navigate to="/workspace/compliance#predict" replace />} />
          <Route path="/modules/policies-procedures" element={<Navigate to="/workspace/policy#pnp" replace />} />
          <Route path="/modules/policy" element={<Navigate to="/workspace/policy#qa" replace />} />
          <Route path="/modules/eligibility-profiler" element={<Navigate to="/workspace/sites#dept" replace />} />
          <Route path="/modules/crosswalk" element={<Navigate to="/workspace/sites#crosswalk" replace />} />
          <Route path="/modules/mcr-mapper" element={<Navigate to="/workspace/sites#mcr" replace />} />
          <Route path="/modules/contract-pharmacy" element={<Navigate to="/workspace/pharmacy#network" replace />} />
          <Route path="/modules/finance" element={<Navigate to="/workspace/finance#contracts" replace />} />
          <Route path="/modules/reconciler" element={<Navigate to="/workspace/finance#reconciliation" replace />} />
          <Route path="/modules/documents" element={<Navigate to="/workspace/data-ops#documents" replace />} />
          <Route path="/modules/cleaner" element={<Navigate to="/workspace/data-ops#cleaner" replace />} />
          <Route path="/modules/reconciler/preview" element={<Navigate to="/workspace/data-ops#reconciler" replace />} />
          {/* Workspace routes */}
          <Route path="/workspace/compliance" element={<ComplianceAudits />} />
          <Route path="/workspace/sites" element={<SitesEligibility />} />
          <Route path="/workspace/pharmacy" element={<PharmacyNetwork />} />
            <Route path="/workspace/finance" element={<FinanceContractsWs />} />
          <Route path="/workspace/policy" element={<PolicyCenter />} />
          <Route path="/workspace/data-ops" element={<DataOps />} />
          <Route path="/workspace/dsh-rrc-impact" element={<DshToRrcImpact />} />
          <Route path="/workspace/predictive-modeling" element={<PredictiveModeling />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;

export function FinanceContracts() {
  return <div>Finance Contracts Module</div>;
}
