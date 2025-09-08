import React, { useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

const PNP_ITEMS = [
  { id: 1, title: "340B Eligibility Policy", summary: "Defines eligibility requirements for 340B participation." },
  { id: 2, title: "340B Purchasing SOP", summary: "Standard operating procedure for 340B drug purchasing." },
];
const FAQ_ITEMS = [
  { id: 1, question: "What is 340B?", answer: "340B is a drug pricing program for eligible healthcare organizations." },
];
const SOP_ITEMS = [
  { id: 1, title: "340B Audit SOP", summary: "Steps for conducting a 340B audit." },
];

interface ComplianceModuleProps {
  selectedArea: string;
  searchTerm: string;
}

export default function ComplianceModule({ selectedArea, searchTerm }: ComplianceModuleProps) {
  const [selectedPNP, setSelectedPNP] = useState<number|null>(null);
  const [selectedFAQ, setSelectedFAQ] = useState<number|null>(null);
  const [selectedSOP, setSelectedSOP] = useState<number|null>(null);

  return (
    <div className="p-8 max-w-4xl mx-auto">
      <h1 className="text-3xl font-bold mb-6 text-blue-900">Compliance</h1>
      <div className="mb-4">Area: <span className="font-semibold">{selectedArea}</span></div>
      <div className="mb-4">Search: <span className="font-semibold">{searchTerm}</span></div>
      {/* Policies & Procedures */}
      <Card className="mb-6 p-6 bg-blue-50 border-blue-200">
        <h2 className="text-xl font-semibold mb-2">Policies & Procedures (P&P)</h2>
        <ul className="mb-4">
          {PNP_ITEMS.map(item => (
            <li key={item.id} className="mb-2">
              <Button variant="outline" size="sm" onClick={()=>setSelectedPNP(item.id)}>{item.title}</Button>
              <span className="ml-2 text-muted-foreground">{item.summary}</span>
            </li>
          ))}
        </ul>
        <Button variant="default">Add New</Button>
        {selectedPNP && (
          <div className="mt-4 p-4 bg-white border rounded shadow">
            <h3 className="font-bold mb-2">{PNP_ITEMS.find(i=>i.id===selectedPNP)?.title}</h3>
            <div>{PNP_ITEMS.find(i=>i.id===selectedPNP)?.summary}</div>
            <Button className="mt-2" size="sm" variant="outline" onClick={()=>setSelectedPNP(null)}>Back</Button>
          </div>
        )}
      </Card>
      {/* FAQs */}
      <Card className="mb-6 p-6 bg-blue-50 border-blue-200">
        <h2 className="text-xl font-semibold mb-2">FAQs</h2>
        <ul className="mb-4">
          {FAQ_ITEMS.map(item => (
            <li key={item.id} className="mb-2">
              <Button variant="outline" size="sm" onClick={()=>setSelectedFAQ(item.id)}>{item.question}</Button>
            </li>
          ))}
        </ul>
        <Button variant="default">Add New</Button>
        {selectedFAQ && (
          <div className="mt-4 p-4 bg-white border rounded shadow">
            <h3 className="font-bold mb-2">{FAQ_ITEMS.find(i=>i.id===selectedFAQ)?.question}</h3>
            <div>{FAQ_ITEMS.find(i=>i.id===selectedFAQ)?.answer}</div>
            <Button className="mt-2" size="sm" variant="outline" onClick={()=>setSelectedFAQ(null)}>Back</Button>
          </div>
        )}
      </Card>
      {/* SOPs */}
      <Card className="mb-6 p-6 bg-blue-50 border-blue-200">
        <h2 className="text-xl font-semibold mb-2">Standard Operating Procedures (SOPs)</h2>
        <ul className="mb-4">
          {SOP_ITEMS.map(item => (
            <li key={item.id} className="mb-2">
              <Button variant="outline" size="sm" onClick={()=>setSelectedSOP(item.id)}>{item.title}</Button>
              <span className="ml-2 text-muted-foreground">{item.summary}</span>
            </li>
          ))}
        </ul>
        <Button variant="default">Add New</Button>
        {selectedSOP && (
          <div className="mt-4 p-4 bg-white border rounded shadow">
            <h3 className="font-bold mb-2">{SOP_ITEMS.find(i=>i.id===selectedSOP)?.title}</h3>
            <div>{SOP_ITEMS.find(i=>i.id===selectedSOP)?.summary}</div>
            <Button className="mt-2" size="sm" variant="outline" onClick={()=>setSelectedSOP(null)}>Back</Button>
          </div>
        )}
      </Card>
    </div>
  );
}
