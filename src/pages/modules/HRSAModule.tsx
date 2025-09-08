import React, { useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

const initialHRSAData = [
  { id: 1, type: "OPAIS", title: "Site Registration", date: "2025-03-01", status: "Complete" },
  { id: 2, type: "HRSA Communication", title: "Audit Notification", date: "2025-05-15", status: "Received" },
  { id: 3, type: "Recertification", title: "Annual Recertification", date: "2025-07-01", status: "Pending" },
];

const initialAuditTable = [
  { fy: "2023", entity: "Entity A", findings: "No issues", recommendation: "Maintain documentation" },
  { fy: "2024", entity: "Entity B", findings: "Missing NPI", recommendation: "Add provider NPI to claims" },
];

interface HRSAModuleProps {
  selectedArea: string;
  searchTerm: string;
}

export default function HRSAModule({ selectedArea, searchTerm }: HRSAModuleProps) {
  const [hrsaData, setHrsaData] = useState(initialHRSAData);
  const [auditTable, setAuditTable] = useState(initialAuditTable);
  const [newDoc, setNewDoc] = useState<{title:string,type:string,date:string,status:string}|null>(null);
  const [editIdx, setEditIdx] = useState<number|null>(null);
  const [editAudit, setEditAudit] = useState<any|null>(null);

  function handleAddDoc(doc: any) {
    setHrsaData(prev => [...prev, { id: prev.length+1, ...doc }]);
    setNewDoc(null);
  }
  function handleDeleteDoc(idx: number) {
    setHrsaData(prev => prev.filter((_,i)=>i!==idx));
  }
  function handleAddAudit(row: any) {
    setAuditTable(prev => [...prev, row]);
    setEditAudit(null);
  }
  function handleDeleteAudit(idx: number) {
    setAuditTable(prev => prev.filter((_,i)=>i!==idx));
  }

  return (
    <div className="p-8 max-w-4xl mx-auto">
      <h1 className="text-3xl font-bold mb-6 text-purple-700">HRSA</h1>
      <div className="mb-4">Area: <span className="font-semibold">{selectedArea}</span></div>
      <div className="mb-4">Search: <span className="font-semibold">{searchTerm}</span></div>
      <Card className="mb-6 p-6 bg-purple-50 border-purple-200">
        <h2 className="text-xl font-semibold mb-4">OPAIS, HRSA Communications, Registration, Recertification</h2>
        <table className="min-w-full text-xs mb-4">
          <thead>
            <tr>
              <th>Type</th><th>Title</th><th>Date</th><th>Status</th><th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {hrsaData.map((doc, idx) => (
              <tr key={doc.id}>
                <td>{doc.type}</td><td>{doc.title}</td><td>{doc.date}</td><td>{doc.status}</td>
                <td><Button size="sm" variant="destructive" onClick={()=>handleDeleteDoc(idx)}>Delete</Button></td>
              </tr>
            ))}
          </tbody>
        </table>
        <Button variant="default" onClick={()=>setNewDoc({title:"",type:"",date:"",status:""})}>Add Document</Button>
        {newDoc && (
          <div className="mt-4 p-4 bg-white border rounded shadow">
            <h3 className="font-bold mb-2">Add Document</h3>
            <input className="mb-2 border rounded px-2 py-1 w-full" title="Type" placeholder="Type" value={newDoc.type} onChange={e=>setNewDoc({...newDoc,type:e.target.value})} />
            <input className="mb-2 border rounded px-2 py-1 w-full" title="Title" placeholder="Title" value={newDoc.title} onChange={e=>setNewDoc({...newDoc,title:e.target.value})} />
            <input className="mb-2 border rounded px-2 py-1 w-full" title="Date" placeholder="Date" type="date" value={newDoc.date} onChange={e=>setNewDoc({...newDoc,date:e.target.value})} />
            <input className="mb-2 border rounded px-2 py-1 w-full" title="Status" placeholder="Status" value={newDoc.status} onChange={e=>setNewDoc({...newDoc,status:e.target.value})} />
            <Button className="mr-2" size="sm" variant="default" onClick={()=>handleAddDoc(newDoc)}>Save</Button>
            <Button size="sm" variant="outline" onClick={()=>setNewDoc(null)}>Cancel</Button>
          </div>
        )}
      </Card>
      <Card className="mb-6 p-6 bg-purple-50 border-purple-200">
        <h2 className="text-xl font-semibold mb-4">FY HRSA Audit Table & Recommendations</h2>
        <table className="min-w-full text-xs mb-4">
          <thead>
            <tr>
              <th>FY</th><th>Entity</th><th>Findings</th><th>Recommendation</th><th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {auditTable.map((row, idx) => (
              <tr key={idx}>
                <td>{row.fy}</td><td>{row.entity}</td><td>{row.findings}</td><td>{row.recommendation}</td>
                <td><Button size="sm" variant="destructive" onClick={()=>handleDeleteAudit(idx)}>Delete</Button></td>
              </tr>
            ))}
          </tbody>
        </table>
        <Button variant="default" onClick={()=>setEditAudit({fy:"",entity:"",findings:"",recommendation:""})}>Add Audit Row</Button>
        {editAudit && (
          <div className="mt-4 p-4 bg-white border rounded shadow">
            <h3 className="font-bold mb-2">Add Audit Row</h3>
            <input className="mb-2 border rounded px-2 py-1 w-full" title="FY" placeholder="FY" value={editAudit.fy} onChange={e=>setEditAudit({...editAudit,fy:e.target.value})} />
            <input className="mb-2 border rounded px-2 py-1 w-full" title="Entity" placeholder="Entity" value={editAudit.entity} onChange={e=>setEditAudit({...editAudit,entity:e.target.value})} />
            <input className="mb-2 border rounded px-2 py-1 w-full" title="Findings" placeholder="Findings" value={editAudit.findings} onChange={e=>setEditAudit({...editAudit,findings:e.target.value})} />
            <input className="mb-2 border rounded px-2 py-1 w-full" title="Recommendation" placeholder="Recommendation" value={editAudit.recommendation} onChange={e=>setEditAudit({...editAudit,recommendation:e.target.value})} />
            <Button className="mr-2" size="sm" variant="default" onClick={()=>handleAddAudit(editAudit)}>Save</Button>
            <Button size="sm" variant="outline" onClick={()=>setEditAudit(null)}>Cancel</Button>
          </div>
        )}
      </Card>
    </div>
  );
}
