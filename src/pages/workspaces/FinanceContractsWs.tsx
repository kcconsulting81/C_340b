import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import FinanceContractsModule from '@/pages/modules/FinanceContracts';
import DataReconciler from '@/pages/modules/DataReconciler';
import React, { useEffect } from 'react';
import { recordRecentWork } from '@/lib/recentWork';
import { useHashTab } from '@/hooks/useHashTab';

function PricingPlaceholder(){ return <div className="text-sm text-muted-foreground">Pricing verification tools coming soon.</div>; }

export default function FinanceContractsWs(){
  const [tab,setTab]=useHashTab('contracts', ['contracts','reconciliation','pricing']);
  useEffect(()=> { recordRecentWork(`Finance:${tab}`, `/workspace/finance#${tab}`); }, [tab]);
  return (
    <div className="p-4 space-y-4">
      <h1 className="text-2xl font-semibold">Finance & Contracts</h1>
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="contracts">Contracts</TabsTrigger>
          <TabsTrigger value="reconciliation">Reconciliation</TabsTrigger>
          <TabsTrigger value="pricing">Pricing</TabsTrigger>
        </TabsList>
        <TabsContent value="contracts"><FinanceContractsModule /></TabsContent>
        <TabsContent value="reconciliation"><DataReconciler /></TabsContent>
        <TabsContent value="pricing"><PricingPlaceholder /></TabsContent>
      </Tabs>
    </div>
  );
}
