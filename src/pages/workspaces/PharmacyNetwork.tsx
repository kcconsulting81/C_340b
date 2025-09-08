import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import ContractPharmacy from '@/pages/modules/ContractPharmacy';
import React, { useEffect } from 'react';
import { recordRecentWork } from '@/lib/recentWork';
import { useHashTab } from '@/hooks/useHashTab';

function OversightPlaceholder(){ return <div className="text-sm text-muted-foreground">Oversight dashboards coming soon.</div>; }
function MedicaidPlaceholder(){ return <div className="text-sm text-muted-foreground">Medicaid carve/duplicate discount analysis coming soon.</div>; }
function RevenuePlaceholder(){ return <div className="text-sm text-muted-foreground">Revenue optimization metrics coming soon.</div>; }

export default function PharmacyNetwork(){
  const [tab,setTab]=useHashTab('network', ['network','oversight','medicaid','revenue']);
  useEffect(()=> { recordRecentWork(`Pharmacy:${tab}`, `/workspace/pharmacy#${tab}`); }, [tab]);
  return (
    <div className="p-4 space-y-4">
      <h1 className="text-2xl font-semibold">Pharmacy Network</h1>
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="network">Network</TabsTrigger>
          <TabsTrigger value="oversight">Oversight</TabsTrigger>
          <TabsTrigger value="medicaid">Medicaid</TabsTrigger>
          <TabsTrigger value="revenue">Revenue</TabsTrigger>
        </TabsList>
        <TabsContent value="network"><ContractPharmacy /></TabsContent>
        <TabsContent value="oversight"><OversightPlaceholder /></TabsContent>
        <TabsContent value="medicaid"><MedicaidPlaceholder /></TabsContent>
        <TabsContent value="revenue"><RevenuePlaceholder /></TabsContent>
      </Tabs>
    </div>
  );
}
