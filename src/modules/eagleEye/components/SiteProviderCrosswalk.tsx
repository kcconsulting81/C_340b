// src/modules/eagleEye/components/SiteProviderCrosswalk.tsx
import React, { useState } from "react";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Card } from "@/components/common/Card";
import { FileUploader } from "@/components/common/FileUploader";
import { Button } from "@/components/ui/button";

export const SiteProviderCrosswalk: React.FC = () => {
  const [siteRows, setSiteRows] = useState<any[]>([]);
  const [providerRows, setProviderRows] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState("sites");

  return (
    <Card title="Site/Provider Crosswalk" className="max-w-2xl mx-auto mt-8">
      <Tabs value={activeTab} onValueChange={setActiveTab} className="mb-6">
        <TabsList>
          <TabsTrigger value="sites">Sites</TabsTrigger>
          <TabsTrigger value="provider">Provider</TabsTrigger>
        </TabsList>
        <TabsContent value="sites">
          <div className="mb-4">
            <FileUploader
              label="Upload Sites Document (Final List)"
              onParsed={parsed => {
                if (parsed.kind === "table") setSiteRows(parsed.rows);
              }}
            />
            {siteRows.length > 0 && (
              <div className="mt-4">
                <div className="font-semibold mb-2">Uploaded Sites ({siteRows.length} rows)</div>
                <div className="overflow-x-auto max-h-64 border rounded bg-white dark:bg-gray-900">
                  <table className="min-w-full text-xs">
                    <thead>
                      <tr>
                        {Object.keys(siteRows[0]).map(col => (
                          <th key={col} className="p-1 border-b">{col}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {siteRows.slice(0,10).map((row, idx) => (
                        <tr key={idx}>
                          {Object.values(row).map((val, i) => (
                            <td key={i} className="p-1 border-b">{String(val)}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {siteRows.length > 10 && <div className="text-xs p-2">Showing first 10 rows</div>}
                </div>
                <Button className="mt-2" size="sm" variant="outline" onClick={()=>setSiteRows([])}>Replace List</Button>
              </div>
            )}
          </div>
          <div className="mt-8 flex justify-end">
            <Button variant="default" size="lg">Create Crosswalk</Button>
          </div>
        </TabsContent>
        <TabsContent value="provider">
          <div className="mb-4">
            <FileUploader
              label="Upload Provider Document (Final List)"
              onParsed={parsed => {
                if (parsed.kind === "table") setProviderRows(parsed.rows);
              }}
            />
            {providerRows.length > 0 && (
              <div className="mt-4">
                <div className="font-semibold mb-2">Uploaded Providers ({providerRows.length} rows)</div>
                <div className="overflow-x-auto max-h-64 border rounded bg-white dark:bg-gray-900">
                  <table className="min-w-full text-xs">
                    <thead>
                      <tr>
                        {Object.keys(providerRows[0]).map(col => (
                          <th key={col} className="p-1 border-b">{col}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {providerRows.slice(0,10).map((row, idx) => (
                        <tr key={idx}>
                          {Object.values(row).map((val, i) => (
                            <td key={i} className="p-1 border-b">{String(val)}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {providerRows.length > 10 && <div className="text-xs p-2">Showing first 10 rows</div>}
                </div>
                <Button className="mt-2" size="sm" variant="outline" onClick={()=>setProviderRows([])}>Replace List</Button>
              </div>
            )}
          </div>
          <div className="mt-8 flex justify-end">
            <Button variant="default" size="lg">Create Crosswalk</Button>
          </div>
        </TabsContent>
      </Tabs>
    </Card>
  );
};
