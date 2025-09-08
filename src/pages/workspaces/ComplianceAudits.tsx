import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import AuditEngine from '@/pages/modules/AuditEngine';
import BillingRulesEngine from '@/pages/modules/BillingRulesEngine';
import CrystalBall from '@/pages/modules/CrystalBall';
import React, { useEffect } from 'react';
import { recordRecentWork } from '@/lib/recentWork';
import { useHashTab } from '@/hooks/useHashTab';

function FindingsPlaceholder() { return <div className="text-sm text-muted-foreground">Findings & Corrective Action Plans view coming soon.</div>; }

export default function ComplianceAudits() {
  const [tab, setTab] = useHashTab('validate', ['validate','rules','findings','trends']);
  useEffect(()=> { recordRecentWork(`Compliance:${tab}`, `/workspace/compliance#${tab}`); }, [tab]);
  return (
    <div className="p-4 space-y-4">
      <h1 className="text-2xl font-semibold">Compliance & Audits</h1>
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="validate">Validate</TabsTrigger>
          <TabsTrigger value="rules">Rules</TabsTrigger>
          <TabsTrigger value="findings">Findings</TabsTrigger>
          <TabsTrigger value="trends">Trends</TabsTrigger>
        </TabsList>
        <TabsContent value="validate"><AuditEngine /></TabsContent>
        <TabsContent value="rules"><BillingRulesEngine /></TabsContent>
        <TabsContent value="findings"><FindingsPlaceholder /></TabsContent>
        <TabsContent value="trends"><CrystalBall /></TabsContent>
      </Tabs>
    </div>
  );
}
