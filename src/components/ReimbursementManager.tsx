import { useState } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Plus, Trash2, Check, X, FileText, Search } from 'lucide-react';

interface ReimbursementMapping {
  ndc: string;
  drugName: string;
  hcpcsCodes: string[];
  cptCodes: string[];
  jCodes: string[];
  qCodes: string[];
  medicareReimbursement: number;
  medicaidReimbursement?: number;
  commercialReimbursement?: number;
  lastUpdated: string;
}

interface ReimbursementManagerProps {
  onMappingChange: (mappings: ReimbursementMapping[]) => void;
}

export function ReimbursementManager({ onMappingChange }: ReimbursementManagerProps) {
  const [mappingList, setMappingList] = useState<ReimbursementMapping[]>([]);
  const [isAdding, setIsAdding] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [newMapping, setNewMapping] = useState<Partial<ReimbursementMapping>>({
    ndc: '',
    drugName: '',
    hcpcsCodes: [],
    cptCodes: [],
    jCodes: [],
    qCodes: [],
    medicareReimbursement: 0,
    medicaidReimbursement: 0,
    commercialReimbursement: 0,
  });

  const normalizeNDC = (ndc: string): string => {
    return ndc.replace(/\D/g, '').padStart(11, '0');
  };

  const parseCodeList = (input: string): string[] => {
    return input.split(',').map(code => code.trim().toUpperCase()).filter(code => code);
  };

  const addMapping = () => {
    if (newMapping.ndc && newMapping.drugName && newMapping.medicareReimbursement) {
      const mapping: ReimbursementMapping = {
        ndc: normalizeNDC(newMapping.ndc),
        drugName: newMapping.drugName,
        hcpcsCodes: newMapping.hcpcsCodes || [],
        cptCodes: newMapping.cptCodes || [],
        jCodes: newMapping.jCodes || [],
        qCodes: newMapping.qCodes || [],
        medicareReimbursement: newMapping.medicareReimbursement,
        medicaidReimbursement: newMapping.medicaidReimbursement,
        commercialReimbursement: newMapping.commercialReimbursement,
        lastUpdated: new Date().toISOString().split('T')[0],
      };
      
      const updated = [...mappingList, mapping];
      setMappingList(updated);
      onMappingChange(updated);
      
      // Reset form
      setNewMapping({
        ndc: '',
        drugName: '',
        hcpcsCodes: [],
        cptCodes: [],
        jCodes: [],
        qCodes: [],
        medicareReimbursement: 0,
        medicaidReimbursement: 0,
        commercialReimbursement: 0,
      });
      setIsAdding(false);
    }
  };

  const removeMapping = (index: number) => {
    const updated = mappingList.filter((_, i) => i !== index);
    setMappingList(updated);
    onMappingChange(updated);
  };

  const handleCMSImport = async () => {
    // Mock CMS data import - in real app would integrate with CMS APIs
    const mockCMSData: ReimbursementMapping[] = [
      {
        ndc: '12345678901',
        drugName: 'Sample Drug A',
        hcpcsCodes: ['J1100'],
        cptCodes: ['96413'],
        jCodes: ['J1100'],
        qCodes: ['Q5101'],
        medicareReimbursement: 125.50,
        medicaidReimbursement: 95.75,
        commercialReimbursement: 145.25,
        lastUpdated: new Date().toISOString().split('T')[0],
      },
      {
        ndc: '98765432101',
        drugName: 'Sample Drug B',
        hcpcsCodes: ['J2250'],
        cptCodes: ['96365'],
        jCodes: ['J2250'],
        qCodes: [],
        medicareReimbursement: 89.25,
        medicaidReimbursement: 72.50,
        commercialReimbursement: 110.75,
        lastUpdated: new Date().toISOString().split('T')[0],
      },
    ];

    const updated = [...mappingList, ...mockCMSData];
    setMappingList(updated);
    onMappingChange(updated);
  };

  const filteredMappings = mappingList.filter(mapping =>
    mapping.drugName.toLowerCase().includes(searchTerm.toLowerCase()) ||
    mapping.ndc.includes(searchTerm) ||
    [...mapping.hcpcsCodes, ...mapping.jCodes, ...mapping.cptCodes, ...mapping.qCodes]
      .some(code => code.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2,
    }).format(amount);
  };

  return (
    <Card className="p-6">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-lg font-semibold">Reimbursement Mapping</h3>
          <p className="text-muted-foreground">Map NDCs to HCPCS/CPT/J/Q codes with reimbursement rates</p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleCMSImport}
          >
            <FileText className="h-4 w-4 mr-2" />
            Import CMS Data
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsAdding(!isAdding)}
          >
            <Plus className="h-4 w-4 mr-2" />
            Add Mapping
          </Button>
        </div>
      </div>

      {/* Search */}
      {mappingList.length > 0 && (
        <div className="flex items-center gap-2 mb-4">
          <Search className="h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search drugs, NDCs, or codes..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="max-w-md"
          />
        </div>
      )}

      {/* Add New Mapping Form */}
      {isAdding && (
        <div className="bg-muted/30 p-4 rounded-lg mb-4 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Input
              placeholder="NDC (will be normalized)"
              value={newMapping.ndc}
              onChange={(e) => setNewMapping({ ...newMapping, ndc: e.target.value })}
            />
            <Input
              placeholder="Drug Name"
              value={newMapping.drugName}
              onChange={(e) => setNewMapping({ ...newMapping, drugName: e.target.value })}
            />
          </div>
          
          <div className="grid grid-cols-2 gap-4">
            <Input
              placeholder="HCPCS Codes (comma separated)"
              value={newMapping.hcpcsCodes?.join(', ')}
              onChange={(e) => setNewMapping({ ...newMapping, hcpcsCodes: parseCodeList(e.target.value) })}
            />
            <Input
              placeholder="CPT Codes (comma separated)"
              value={newMapping.cptCodes?.join(', ')}
              onChange={(e) => setNewMapping({ ...newMapping, cptCodes: parseCodeList(e.target.value) })}
            />
          </div>
          
          <div className="grid grid-cols-2 gap-4">
            <Input
              placeholder="J Codes (comma separated)"
              value={newMapping.jCodes?.join(', ')}
              onChange={(e) => setNewMapping({ ...newMapping, jCodes: parseCodeList(e.target.value) })}
            />
            <Input
              placeholder="Q Codes (comma separated)"
              value={newMapping.qCodes?.join(', ')}
              onChange={(e) => setNewMapping({ ...newMapping, qCodes: parseCodeList(e.target.value) })}
            />
          </div>
          
          <div className="grid grid-cols-3 gap-4">
            <Input
              type="number"
              placeholder="Medicare Reimbursement"
              value={newMapping.medicareReimbursement}
              onChange={(e) => setNewMapping({ ...newMapping, medicareReimbursement: parseFloat(e.target.value) })}
              step="0.01"
            />
            <Input
              type="number"
              placeholder="Medicaid Reimbursement (optional)"
              value={newMapping.medicaidReimbursement}
              onChange={(e) => setNewMapping({ ...newMapping, medicaidReimbursement: parseFloat(e.target.value) })}
              step="0.01"
            />
            <Input
              type="number"
              placeholder="Commercial Reimbursement (optional)"
              value={newMapping.commercialReimbursement}
              onChange={(e) => setNewMapping({ ...newMapping, commercialReimbursement: parseFloat(e.target.value) })}
              step="0.01"
            />
          </div>
          
          <div className="flex gap-2">
            <Button size="sm" onClick={addMapping}>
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

      {/* Mapping List */}
      {filteredMappings.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-sm font-medium">
            Reimbursement Mappings ({filteredMappings.length} of {mappingList.length})
          </h4>
          <div className="max-h-96 overflow-y-auto space-y-2">
            {filteredMappings.map((mapping, index) => (
              <div key={index} className="p-4 bg-medical-light rounded-lg border border-medical/20">
                <div className="flex items-start justify-between mb-2">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="font-mono text-sm">{mapping.ndc}</span>
                      <span className="font-medium">{mapping.drugName}</span>
                    </div>
                    
                    {/* Codes */}
                    <div className="flex flex-wrap gap-2 mb-2">
                      {mapping.hcpcsCodes.map(code => (
                        <Badge key={code} variant="secondary" className="text-xs">HCPCS: {code}</Badge>
                      ))}
                      {mapping.cptCodes.map(code => (
                        <Badge key={code} variant="outline" className="text-xs">CPT: {code}</Badge>
                      ))}
                      {mapping.jCodes.map(code => (
                        <Badge key={code} variant="default" className="text-xs">J: {code}</Badge>
                      ))}
                      {mapping.qCodes.map(code => (
                        <Badge key={code} variant="destructive" className="text-xs">Q: {code}</Badge>
                      ))}
                    </div>
                    
                    {/* Reimbursement Rates */}
                    <div className="grid grid-cols-3 gap-4 text-sm">
                      <div>
                        <span className="text-muted-foreground">Medicare: </span>
                        <span className="font-medium">{formatCurrency(mapping.medicareReimbursement)}</span>
                      </div>
                      {mapping.medicaidReimbursement && (
                        <div>
                          <span className="text-muted-foreground">Medicaid: </span>
                          <span className="font-medium">{formatCurrency(mapping.medicaidReimbursement)}</span>
                        </div>
                      )}
                      {mapping.commercialReimbursement && (
                        <div>
                          <span className="text-muted-foreground">Commercial: </span>
                          <span className="font-medium">{formatCurrency(mapping.commercialReimbursement)}</span>
                        </div>
                      )}
                    </div>
                    
                    <div className="text-xs text-muted-foreground mt-1">
                      Last updated: {mapping.lastUpdated}
                    </div>
                  </div>
                  
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => removeMapping(index)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {mappingList.length === 0 && !isAdding && (
        <div className="text-center py-8 text-muted-foreground">
          <FileText className="h-8 w-8 mx-auto mb-2 opacity-50" />
          <p>No reimbursement mappings configured</p>
          <p className="text-sm">Import CMS data or add mappings manually</p>
        </div>
      )}
    </Card>
  );
}