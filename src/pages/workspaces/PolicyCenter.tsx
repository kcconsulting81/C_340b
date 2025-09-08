import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import PoliciesProcedures from '@/pages/modules/PoliciesProcedures';
import PolicyAssistant from '@/pages/modules/PolicyAssistant';
import React, { useEffect } from 'react';
import { recordRecentWork } from '@/lib/recentWork';
import { useHashTab } from '@/hooks/useHashTab';

function RecertPlaceholder(){ return <div className="text-sm text-muted-foreground">Annual recertification workflow coming soon.</div>; }
function BreachPlaceholder(){ return <div className="text-sm text-muted-foreground">Breach response templates coming soon.</div>; }

export default function PolicyCenter(){
  const [tab,setTab]=useHashTab('pnp', ['pnp','qa','recert','breach']);
  useEffect(()=> { recordRecentWork(`Policy:${tab}`, `/workspace/policy#${tab}`); }, [tab]);
  return (
    <div className="p-4 space-y-4">
      <h1 className="text-2xl font-semibold">Policy Center</h1>
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="pnp">P&P</TabsTrigger>
          <TabsTrigger value="qa">Q&A Builder</TabsTrigger>
          <TabsTrigger value="recert">Recertification</TabsTrigger>
          <TabsTrigger value="breach">Breach</TabsTrigger>
        </TabsList>
        <TabsContent value="pnp"><PoliciesProcedures /></TabsContent>
        <TabsContent value="qa"><PolicyAssistant /></TabsContent>
        <TabsContent value="recert"><RecertPlaceholder /></TabsContent>
        <TabsContent value="breach"><BreachPlaceholder /></TabsContent>
      </Tabs>
    </div>
  );
}
