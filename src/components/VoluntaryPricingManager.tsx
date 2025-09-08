import { useState } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Plus, Trash2, Check, X, FileText } from 'lucide-react';

interface VoluntaryPricing {
  ndc: string;
  drugName: string;
  manufacturer: string;
  voluntary340BPrice: number;
  effectiveDate: string;
  notes: string;
}

interface VoluntaryPricingManagerProps {
  onPricingChange: (pricing: VoluntaryPricing[]) => void;
}

export function VoluntaryPricingManager({ onPricingChange }: VoluntaryPricingManagerProps) {
  const [pricingList, setPricingList] = useState<VoluntaryPricing[]>([]);
  const [isAdding, setIsAdding] = useState(false);
  const [newPricing, setNewPricing] = useState<Partial<VoluntaryPricing>>({
    ndc: '',
    drugName: '',
    manufacturer: '',
    voluntary340BPrice: 0,
    effectiveDate: '',
    notes: '',
  });

  const normalizeNDC = (ndc: string): string => {
    return ndc.replace(/\D/g, '').padStart(11, '0');
  };

  const addPricing = () => {
    if (newPricing.ndc && newPricing.drugName && newPricing.manufacturer && newPricing.voluntary340BPrice) {
      const pricing: VoluntaryPricing = {
        ndc: normalizeNDC(newPricing.ndc),
        drugName: newPricing.drugName,
        manufacturer: newPricing.manufacturer,
        voluntary340BPrice: newPricing.voluntary340BPrice,
        effectiveDate: newPricing.effectiveDate || new Date().toISOString().split('T')[0],
        notes: newPricing.notes || '',
      };
      
      const updated = [...pricingList, pricing];
      setPricingList(updated);
      onPricingChange(updated);
      
      // Reset form
      setNewPricing({
        ndc: '',
        drugName: '',
        manufacturer: '',
        voluntary340BPrice: 0,
        effectiveDate: '',
        notes: '',
      });
      setIsAdding(false);
    }
  };

  const removePricing = (index: number) => {
    const updated = pricingList.filter((_, i) => i !== index);
    setPricingList(updated);
    onPricingChange(updated);
  };

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const text = e.target?.result as string;
        const lines = text.split('\n').filter(line => line.trim());
        const header = lines[0];
        
        // Simple CSV parsing - in real app would use proper CSV parser
        const pricingData: VoluntaryPricing[] = lines.slice(1).map(line => {
          const [ndc, drugName, manufacturer, price, date, notes] = line.split(',');
          return {
            ndc: normalizeNDC(ndc?.trim() || ''),
            drugName: drugName?.trim() || '',
            manufacturer: manufacturer?.trim() || '',
            voluntary340BPrice: parseFloat(price?.trim() || '0'),
            effectiveDate: date?.trim() || new Date().toISOString().split('T')[0],
            notes: notes?.trim() || '',
          };
        }).filter(p => p.ndc && p.drugName);
        
        const updated = [...pricingList, ...pricingData];
        setPricingList(updated);
        onPricingChange(updated);
      } catch (error) {
        console.error('Error parsing voluntary pricing file:', error);
      }
    };
    reader.readAsText(file);
  };

  return (
    <Card className="p-6">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-lg font-semibold">Voluntary 340B Pricing</h3>
          <p className="text-muted-foreground">Track orphan drugs with manufacturer voluntary 340B pricing</p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => document.getElementById('voluntary-pricing-file')?.click()}
          >
            <FileText className="h-4 w-4 mr-2" />
            Import CSV
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsAdding(!isAdding)}
          >
            <Plus className="h-4 w-4 mr-2" />
            Add Drug
          </Button>
        </div>
      </div>

      <input
        id="voluntary-pricing-file"
        type="file"
        className="hidden"
        accept=".csv"
        onChange={handleFileUpload}
      />

      {/* Add New Pricing Form */}
      {isAdding && (
        <div className="bg-muted/30 p-4 rounded-lg mb-4 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Input
              placeholder="NDC (will be normalized)"
              value={newPricing.ndc}
              onChange={(e) => setNewPricing({ ...newPricing, ndc: e.target.value })}
            />
            <Input
              placeholder="Drug Name"
              value={newPricing.drugName}
              onChange={(e) => setNewPricing({ ...newPricing, drugName: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Input
              placeholder="Manufacturer"
              value={newPricing.manufacturer}
              onChange={(e) => setNewPricing({ ...newPricing, manufacturer: e.target.value })}
            />
            <Input
              type="number"
              placeholder="Voluntary 340B Price"
              value={newPricing.voluntary340BPrice}
              onChange={(e) => setNewPricing({ ...newPricing, voluntary340BPrice: parseFloat(e.target.value) })}
              step="0.01"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Input
              type="date"
              placeholder="Effective Date"
              value={newPricing.effectiveDate}
              onChange={(e) => setNewPricing({ ...newPricing, effectiveDate: e.target.value })}
            />
            <div></div>
          </div>
          <Textarea
            placeholder="Notes (optional)"
            value={newPricing.notes}
            onChange={(e) => setNewPricing({ ...newPricing, notes: e.target.value })}
            className="min-h-20"
          />
          <div className="flex gap-2">
            <Button size="sm" onClick={addPricing}>
              <Check className="h-4 w-4 mr-2" />
              Add
            </Button>
            <Button variant="outline" size="sm" onClick={() => setIsAdding(false)}>
              <X className="h-4 w-4 mr-2" />
              Cancel
            </Button>
          </div>
        </div>
      )}

      {/* Pricing List */}
      {pricingList.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-sm font-medium">Configured Voluntary Pricing ({pricingList.length} drugs)</h4>
          <div className="max-h-64 overflow-y-auto space-y-2">
            {pricingList.map((pricing, index) => (
              <div key={index} className="flex items-center justify-between p-3 bg-success-light rounded-lg border border-success/20">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-mono text-sm">{pricing.ndc}</span>
                    <span className="font-medium">{pricing.drugName}</span>
                    <Badge variant="default" className="text-xs">Vol 340B</Badge>
                  </div>
                  <div className="flex items-center gap-4 text-sm text-muted-foreground">
                    <span>Mfg: {pricing.manufacturer}</span>
                    <span>Price: ${pricing.voluntary340BPrice.toFixed(2)}</span>
                    <span>Effective: {pricing.effectiveDate}</span>
                  </div>
                  {pricing.notes && (
                    <div className="text-xs text-muted-foreground mt-1">{pricing.notes}</div>
                  )}
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => removePricing(index)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}

      {pricingList.length === 0 && !isAdding && (
        <div className="text-center py-8 text-muted-foreground">
          <FileText className="h-8 w-8 mx-auto mb-2 opacity-50" />
          <p>No voluntary 340B pricing configured</p>
          <p className="text-sm">Add drugs manually or import from CSV</p>
        </div>
      )}
    </Card>
  );
}