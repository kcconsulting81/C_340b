import React, { useState } from "react";
import Papa from "papaparse";
import * as XLSX from "xlsx";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import DataTable from "@/components/common/DataTable";

const LIST_TYPES = [
  { key: "sites", label: "Sites" },
  { key: "providers", label: "Providers" },
  { key: "orphanDrugs", label: "Orphan Drugs" },
  { key: "restrictedDrugs", label: "Manufacturer Restricted Drugs" }
];

const initialLists = {
  sites: [],
  providers: [],
  orphanDrugs: [],
  restrictedDrugs: []
};

interface MasterReferenceModuleProps {
  selectedArea: string;
  searchTerm: string;
}

export default function MasterReferenceModule({ selectedArea, searchTerm }: MasterReferenceModuleProps) {
  const [selectedList, setSelectedList] = useState(LIST_TYPES[0].key);
  const [lists, setLists] = useState(initialLists);
  const [officialDate, setOfficialDate] = useState<string>("");
  const [editIdx, setEditIdx] = useState<number|null>(null);
  const [editRow, setEditRow] = useState<any|null>(null);

  function handleAdd(row: any) {
    setLists(prev => ({ ...prev, [selectedList]: [...prev[selectedList], row] }));
  }
  function handleDelete(idx: number) {
    setLists(prev => ({ ...prev, [selectedList]: prev[selectedList].filter((_,i)=>i!==idx) }));
    setEditIdx(null); setEditRow(null);
  }
  function handleUpdate(idx: number, row: any) {
    setLists(prev => ({ ...prev, [selectedList]: prev[selectedList].map((r,i)=>i===idx?row:r) }));
    setEditIdx(null); setEditRow(null);
  }

  const currentRows = lists[selectedList];

  function handleBulkUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const ext = file.name.split('.').pop()?.toLowerCase();
    if (ext === "csv") {
      Papa.parse(file, {
        header: true,
        complete: (results) => {
          if (Array.isArray(results.data)) {
            setLists(prev => ({ ...prev, [selectedList]: [...prev[selectedList], ...results.data.filter(row => Object.keys(row).length > 0)] }));
          }
        }
      });
    } else if (ext === "xls" || ext === "xlsx") {
      const reader = new FileReader();
      reader.onload = (evt) => {
        const data = new Uint8Array(evt.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: "array" });
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        const json = XLSX.utils.sheet_to_json(worksheet);
        setLists(prev => ({ ...prev, [selectedList]: [...prev[selectedList], ...json] }));
      };
      reader.readAsArrayBuffer(file);
    } else {
      alert("Unsupported file type. Please upload a CSV or Excel file.");
    }
    e.target.value = "";
  }

  return (
    <div className="p-8 max-w-4xl mx-auto">
      <h1 className="text-3xl font-bold mb-6 text-green-700">Master Reference</h1>
      <div className="mb-4">Area: <span className="font-semibold">{selectedArea}</span></div>
      <div className="mb-4">Search: <span className="font-semibold">{searchTerm}</span></div>
      <Card className="mb-6 p-6 bg-green-50 border-green-200">
        <div className="flex gap-3 mb-4">
          {LIST_TYPES.map(list => (
            <Button key={list.key} variant={selectedList===list.key?"default":"outline"} onClick={()=>setSelectedList(list.key)}>{list.label}</Button>
          ))}
        </div>
        <div className="mb-4">
          <label className="font-semibold mr-2">Official List Date:</label>
          <input type="date" value={officialDate} onChange={e=>setOfficialDate(e.target.value)} className="border rounded px-2 py-1" title="Official List Date" placeholder="Select official date" />
        </div>
        <div className="mb-4 flex items-center gap-4">
          <label className="font-semibold">Bulk Upload:</label>
          <input
            type="file"
            accept=".csv,.xls,.xlsx"
            onChange={handleBulkUpload}
            className="border rounded px-2 py-1"
            title="Bulk Upload File"
            placeholder="Choose a CSV or Excel file"
          />
        </div>
        <DataTable rows={currentRows} columns={Object.keys(currentRows[0]||{})} />
        <Button variant="default" className="mt-4" onClick={()=>setEditRow({})}>Add New</Button>
        {currentRows.map((row, idx) => (
          <div key={idx} className="flex gap-2 mt-2">
            <Button size="sm" variant="outline" onClick={()=>{setEditIdx(idx);setEditRow(row);}}>Edit</Button>
            <Button size="sm" variant="destructive" onClick={()=>handleDelete(idx)}>Delete</Button>
          </div>
        ))}
        {editRow !== null && (
          <div className="mt-6 p-4 bg-white border rounded shadow">
            <h3 className="font-bold mb-2">{editIdx!==null?"Edit Row":"Add New Row"}</h3>
            {Object.keys(editRow).map((col,i)=>(
              <div key={col} className="mb-2">
                <label className="font-semibold mr-2">{col}:</label>
                <input value={editRow[col]||""} onChange={e=>setEditRow({...editRow,[col]:e.target.value})} className="border rounded px-2 py-1" title={col} placeholder={`Enter ${col}`} />
              </div>
            ))}
            <Button className="mr-2" size="sm" variant="default" onClick={()=>{
              if(editIdx!==null) handleUpdate(editIdx,editRow);
              else handleAdd(editRow);
            }}>Save</Button>
            <Button size="sm" variant="outline" onClick={()=>{setEditIdx(null);setEditRow(null);}}>Cancel</Button>
          </div>
        )}
      </Card>
    </div>
  );
}
