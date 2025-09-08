

import React, { useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import ComplianceModule from "./ComplianceModule";
import AuditModule from "./AuditModule";
import MasterReferenceModule from "./MasterReferenceModule";

import AnalyticsModule from "./AnalyticsModule";
import HRSAModule from "./HRSAModule";
// import PredictiveModeling from "../PredictiveModeling";
import PredictiveModeling from "../PredictiveModeling";
/**
 * Fix import path for PredictiveModeling module.
 */


const LOCATIONS = [
  { key: "mount-carmel", label: "Mount Carmel Health System", color: "#8B1E41", image: "/location-images/mount-carmel.png" },
  { key: "st-ann", label: "Mount Carmel St. Ann's", color: "#EF4A81", image: "/location-images/st-ann.png" },
  { key: "retail", label: "Mount Carmel Owned Retail", color: "#51C2B9", image: "/location-images/retail.png" },
  { key: "cp", label: "Mount Carmel Owned Contract Pharmacy", color: "#2F246C", image: "/location-images/cp.jpg" },
  { key: "external-cp", label: "External Contract Pharmacy", color: "#F26A21", image: "/location-images/external-cp.png" },
  { key: "predictive", label: "Predictive Analytics", color: "#17548C", image: "/location-images/predictive.png" }
];

const MODULES = [
  { key: "compliance", label: "Compliance", color: "#8B1E41" }, // Mustum
  { key: "audit", label: "Audit", color: "#232023" }, // Charcoal
  { key: "master", label: "Master Reference", color: "#51C2B9" }, // Turquoise
  { key: "analytics", label: "Analytics", color: "#EF4A81" }, // Cerise
  { key: "hrsa", label: "HRSA", color: "#2F246C" }, // Indigo
  { key: "predictive", label: "Predictive Modeling", color: "#17548C" } // Blue
];


export default function DashboardLayout() {
  const [selectedLocation, setSelectedLocation] = useState<string|null>(null);
  const [activeModule, setActiveModule] = useState<string|null>(null);
  const [searchTerm, setSearchTerm] = useState("");


  function renderModule() {
    const props = { selectedArea: selectedLocation ?? "", searchTerm };
    switch (activeModule) {
      case "compliance": return <ComplianceModule {...props} />;
      case "audit": return <AuditModule {...props} />;
      case "master": return <MasterReferenceModule {...props} />;
      case "analytics": return <AnalyticsModule {...props} />;
      case "hrsa": return <HRSAModule {...props} />;
      case "predictive": return <PredictiveModeling />;
      default: return null;
    }
  }


  return (
    <div className="min-h-screen flex bg-cloud">
      {/* Sidebar only visible after location is selected */}
      {selectedLocation && (
        <aside className="w-64 bg-primary text-softwhite flex flex-col py-8 px-4 shadow-lg">
          <h2 className="text-2xl font-bold mb-8 tracking-tight text-softwhite">{selectedLocation}</h2>
          <input
            type="text"
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            placeholder="Search..."
            className="mb-4 px-3 py-2 rounded border text-charcoal bg-softwhite"
          />
          <nav className="flex flex-col gap-3">
            {MODULES.map(module => (
              <Button
                key={module.key}
                variant={activeModule === module.key ? "default" : "outline"}
                className={`font-semibold rounded-lg px-4 py-2 mb-2`}
                style={{ background: module.color, color: '#FFFDF9' }}
                onClick={() => setActiveModule(module.key)}
              >
                {module.label}
              </Button>
            ))}
          </nav>
        </aside>
      )}
      {/* Main Content */}
      <main className="flex-1 p-12 bg-softwhite">
        {!selectedLocation ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {LOCATIONS.map(loc => (
              <Card
                key={loc.key}
                className="relative flex flex-col items-center justify-end h-64 shadow-xl rounded-2xl cursor-pointer transition hover:scale-105 overflow-hidden"
                style={{ background: loc.color, color: '#FFFDF9' }}
                onClick={() => setSelectedLocation(loc.label)}
              >
                <img
                  src={loc.image}
                  alt={loc.label}
                  className="absolute inset-0 w-full h-full object-cover opacity-70 dashboard-img-bg"
                />
                <div className="relative z-10 w-full text-center p-6 bg-black/40 rounded-b-2xl">
                  <h3 className="text-2xl font-bold mb-2 tracking-tight drop-shadow-lg text-softwhite">{loc.label}</h3>
                  <div className="text-lg opacity-80 text-softwhite">Click to view stats & modules</div>
                </div>
              </Card>
            ))}
          </div>
        ) : (
          activeModule ? renderModule() : (
            <div className="flex flex-col items-center justify-center h-full">
              <h2 className="text-3xl font-bold mb-6">{selectedLocation} Overview</h2>
              <p className="text-lg mb-8">Select a module from the sidebar to view analytics, compliance, audit, and more.</p>
              {/* Placeholder for overall stats/analytics */}
              <div className="w-full max-w-2xl bg-cloud rounded-xl shadow-lg p-8">
                <h3 className="text-xl font-semibold mb-4">Overall Stats & Analytics</h3>
                <div className="text-gray-700">[Stats and analytics for {selectedLocation} will appear here]</div>
              </div>
            </div>
          )
        )}
      </main>
    </div>
  );
}
