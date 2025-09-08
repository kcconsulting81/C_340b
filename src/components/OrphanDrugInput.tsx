import { useState } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Upload, FileText, Trash2, AlertCircle } from 'lucide-react';

interface OrphanDrugInputProps {
  onNDCsChange: (ndcs: string[]) => void;
}

export function OrphanDrugInput({ onNDCsChange }: OrphanDrugInputProps) {
  const [ndcText, setNDCText] = useState('');
  const [ndcList, setNDCList] = useState<string[]>([]);

  const normalizeNDC = (ndc: string): string => {
    // Strip all non-numeric characters and pad to 11 digits
    const cleanNDC = ndc.replace(/\D/g, '');
    return cleanNDC.padStart(11, '0');
  };

  const handleTextareaChange = (value: string) => {
    setNDCText(value);
    
    // Parse NDCs from text (split by lines, commas, or spaces)
    const rawNDCs = value
      .split(/[\n,\s]+/)
      .map(ndc => ndc.trim())
      .filter(ndc => ndc.length > 0);
    
    const normalizedNDCs = rawNDCs.map(normalizeNDC);
    setNDCList(normalizedNDCs);
    onNDCsChange(normalizedNDCs);
  };

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target?.result as string;
      setNDCText(text);
      handleTextareaChange(text);
    };
    reader.readAsText(file);
  };

  const clearAll = () => {
    setNDCText('');
    setNDCList([]);
    onNDCsChange([]);
  };

  return (
    <Card className="p-6">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-lg font-semibold">Orphan Drug List</h3>
          <p className="text-muted-foreground">Upload file or paste NDC codes</p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => document.getElementById('orphan-file-input')?.click()}
          >
            <Upload className="h-4 w-4 mr-2" />
            Upload File
          </Button>
          {ndcList.length > 0 && (
            <Button variant="outline" size="sm" onClick={clearAll}>
              <Trash2 className="h-4 w-4 mr-2" />
              Clear
            </Button>
          )}
        </div>
      </div>

      <input
        id="orphan-file-input"
        type="file"
        className="hidden"
        accept=".txt,.csv"
        onChange={handleFileUpload}
      />

      <Textarea
        placeholder="Enter NDC codes (one per line, or separated by commas/spaces)&#10;Example:&#10;12345-6789-01&#10;98765-4321-02"
        value={ndcText}
        onChange={(e) => handleTextareaChange(e.target.value)}
        className="min-h-32 mb-4 font-mono text-sm"
      />

      {ndcList.length > 0 && (
        <div className="bg-medical-light p-4 rounded-lg border border-medical/20">
          <div className="flex items-center gap-2 mb-2">
            <FileText className="h-4 w-4 text-medical" />
            <span className="text-sm font-medium text-medical">
              {ndcList.length} NDCs processed
            </span>
          </div>
          <div className="text-xs text-muted-foreground">
            NDCs are automatically normalized to 11-digit format for matching
          </div>
        </div>
      )}

      {ndcText && ndcList.length === 0 && (
        <div className="bg-warning-light p-4 rounded-lg border border-warning/20">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-warning" />
            <span className="text-sm font-medium text-warning">
              No valid NDCs found in input
            </span>
          </div>
        </div>
      )}
    </Card>
  );
}