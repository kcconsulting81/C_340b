import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import DocumentManager from '@/pages/modules/DocumentManager';
import DataCleaner from '@/pages/modules/DataCleaner';
import ReconcilerPreview from '@/pages/modules/ReconcilerPreview'; // ensure path matches existing file
import React, { useEffect } from 'react';
import { recordRecentWork } from '@/lib/recentWork';
import { useHashTab } from '@/hooks/useHashTab';

function ImportsPlaceholder(){ return <div className="text-sm text-muted-foreground">Bulk ingestion & mapping pipelines coming soon.</div>; }
function NormalizationPlaceholder(){ return <div className="text-sm text-muted-foreground">Normalization profiles & transformations coming soon.</div>; }

export default function DataOps(){
  const [tab,setTab]=useHashTab('documents', ['documents','cleaner','reconciler','imports','normalization']);
  useEffect(()=> { recordRecentWork(`DataOps:${tab}`, `/workspace/data-ops#${tab}`); }, [tab]);
  return (
    <div className="p-4 space-y-4">
      <h1 className="text-2xl font-semibold">Data Ops</h1>
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="documents">Documents</TabsTrigger>
          <TabsTrigger value="cleaner">Cleaner</TabsTrigger>
          <TabsTrigger value="reconciler">Reconciler</TabsTrigger>
          <TabsTrigger value="imports">Imports</TabsTrigger>
          <TabsTrigger value="normalization">Normalization</TabsTrigger>
        </TabsList>
        <TabsContent value="documents"><DocumentManager /></TabsContent>
        <TabsContent value="cleaner"><DataCleaner /></TabsContent>
        <TabsContent value="reconciler"><ReconcilerPreview /></TabsContent>
        <TabsContent value="imports"><ImportsPlaceholder /></TabsContent>
        <TabsContent value="normalization"><NormalizationPlaceholder /></TabsContent>
      </Tabs>
    </div>
  );
}
