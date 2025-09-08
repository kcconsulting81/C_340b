import React from "react";
import { SiteProviderCrosswalk } from "@/modules/eagleEye/components/SiteProviderCrosswalk";
import { Card } from "@/components/ui/card";

const SitesEligibility: React.FC = () => {
  return (
    <main className="min-h-screen bg-gray-50 dark:bg-gray-900 text-gray-900 dark:text-gray-100">
      <Card className="max-w-3xl mx-auto mt-8 p-6">
        <h1 className="text-2xl font-bold mb-4">Sites & Eligibility</h1>
        <SiteProviderCrosswalk />
      </Card>
    </main>
  );
};

export default SitesEligibility;
