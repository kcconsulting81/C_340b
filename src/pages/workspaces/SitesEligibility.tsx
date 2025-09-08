import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import CrosswalkBuilder from '@/pages/modules/CrosswalkBuilder';
import CostReportMapper from '@/pages/modules/CostReportMapper';
import EligibilityProfiler from '@/pages/modules/EligibilityProfiler';
import React, { useEffect } from 'react';
import { recordRecentWork } from '@/lib/recentWork';
import { useHashTab } from '@/hooks/useHashTab';

function OpaisPlaceholder() { return <div className="text-sm text-muted-foreground">OPAIS sync tools coming soon.</div>; }

export default function SitesEligibility() {
  const [tab,setTab] = useHashTab('crosswalk', ['crosswalk','mcr','dept','opais']);
  useEffect(()=> { recordRecentWork(`Sites:${tab}`, `/workspace/sites#${tab}`); }, [tab]);
  return (
    <div className="p-4 space-y-4">
      <h1 className="text-2xl font-semibold">Sites & Eligibility</h1>
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="crosswalk">Crosswalk</TabsTrigger>
          <TabsTrigger value="mcr">MCR</TabsTrigger>
          <TabsTrigger value="dept">Dept Eligibility</TabsTrigger>
          <TabsTrigger value="opais">OPAIS</TabsTrigger>
        </TabsList>
        <TabsContent value="crosswalk"><CrosswalkBuilder /></TabsContent>
        <TabsContent value="mcr"><CostReportMapper /></TabsContent>
        <TabsContent value="dept"><EligibilityProfiler /></TabsContent>
        <TabsContent value="opais"><OpaisPlaceholder /></TabsContent>
      </Tabs>
    </div>
  );
}
