import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { FileUpload } from '@/components/FileUpload';
import { OrphanDrugInput } from '@/components/OrphanDrugInput';
import { AnalysisResults } from '@/components/AnalysisResults';
import { PivotTable } from '@/components/PivotTable';
import { VoluntaryPricingManager } from '@/components/VoluntaryPricingManager';
import { ReimbursementManager } from '@/components/ReimbursementManager';
import { PivotTableBuilder } from '@/utils/pivotUtils';
import { Play, Calculator, FileSpreadsheet, Pill, AlertTriangle, Database, Settings, BarChart3 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

interface PurchaseRecord {
  date: string;
  ndc: string;
  drugName: string;
  quantity: number;
  accountType: '340B' | 'GPO' | 'WAC';
  unitPrice: number;
  extendedCost: number;
  site: string;
}

interface CatalogRecord {
  ndc: string;
  gpoPrice: number;
}

interface VoluntaryPricing {
  ndc: string;
  drugName: string;
  manufacturer: string;
  voluntary340BPrice: number;
  effectiveDate: string;
  notes: string;
}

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

interface PivotData {
  site: string;
  ndc: string;
  drugName: string;
  accountType: '340B' | 'GPO' | 'WAC';
  totalQuantity: number;
  averagePrice: number;
  totalSpend: number;
  isOrphan: boolean;
  hasVoluntary340B: boolean;
  reimbursementCodes: string[];
  reimbursementAmount?: number;
}

interface AnalysisResults {
  siteAnalysis: AnalysisData[];
  breakdowns: {
    orphanImpact: number;
    nonOrphanImpact: number;
    topNDCs: Array<{
      ndc: string;
      drugName: string;
      impact: number;
      isOrphan: boolean;
    }>;
  };
}

interface AnalysisData {
  site: string;
  dshSpend: number;
  rrcSpend: number;
  exitSpend: number;
  rrcImpact: number;
  exitImpact: number;
}

export default function Dashboard() {
  const [purchaseFiles, setPurchaseFiles] = useState<File[]>([]);
  const [orphanNDCs, setOrphanNDCs] = useState<string[]>([]);
  const [catalogFiles, setCatalogFiles] = useState<File[]>([]);
  const [voluntaryPricing, setVoluntaryPricing] = useState<VoluntaryPricing[]>([]);
  const [reimbursementMappings, setReimbursementMappings] = useState<ReimbursementMapping[]>([]);
  const [fteAdjustment, setFteAdjustment] = useState<number>(0);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [processingProgress, setProcessingProgress] = useState(0);
  const [pivotData, setPivotData] = useState<PivotData[]>([]);
  const [results, setResults] = useState<AnalysisResults | null>(null);
  const [activeTab, setActiveTab] = useState('setup');
  const { toast } = useToast();

  // Mock data processing - in real app this would parse CSV/XLSX files using column mapping
  const processPurchaseData = async (files: File[]): Promise<PurchaseRecord[]> => {
    // Column mapping: A=Date, D=NDC, E=Drug Name, F=Quantity, G=Account Type, H=Unit Price, I=Extended Cost
    // This is a simplified mock - real implementation would use libraries like papaparse or xlsx
    const mockData: PurchaseRecord[] = [
      { date: '2024-01-15', ndc: '12345678901', drugName: 'Drug A', quantity: 100, accountType: '340B', unitPrice: 10.50, extendedCost: 1050, site: 'East' },
      { date: '2024-01-16', ndc: '98765432101', drugName: 'Drug B', quantity: 100, accountType: 'GPO', unitPrice: 25.00, extendedCost: 2500, site: 'East' },
      { date: '2024-01-17', ndc: '11111111111', drugName: 'Drug C', quantity: 100, accountType: 'WAC', unitPrice: 45.00, extendedCost: 4500, site: 'Grove City' },
      { date: '2024-01-18', ndc: '22222222222', drugName: 'Drug D', quantity: 100, accountType: '340B', unitPrice: 15.75, extendedCost: 1575, site: 'Retail' },
      { date: '2024-01-19', ndc: '33333333333', drugName: 'Drug E', quantity: 50, accountType: 'GPO', unitPrice: 30.00, extendedCost: 1500, site: 'East' },
      { date: '2024-01-20', ndc: '44444444444', drugName: 'Drug F', quantity: 75, accountType: 'WAC', unitPrice: 80.00, extendedCost: 6000, site: 'Retail' },
    ];
    return mockData;
  };

  // Mock catalog processing - in real app would parse catalog files
  const processCatalogData = async (files: File[]): Promise<CatalogRecord[]> => {
    // Mock catalog data for NDCs that might be missing GPO prices
    const mockCatalog: CatalogRecord[] = [
      { ndc: '12345678901', gpoPrice: 12.00 },
      { ndc: '98765432101', gpoPrice: 24.50 },
      { ndc: '11111111111', gpoPrice: 42.00 },
      { ndc: '55555555555', gpoPrice: 35.00 },
      { ndc: '66666666666', gpoPrice: 28.00 },
    ];
    return mockCatalog;
  };

  const runAnalysis = async () => {
    if (purchaseFiles.length === 0) {
      toast({
        title: "Missing Files",
        description: "Please upload purchase detail files to run analysis.",
        variant: "destructive",
      });
      return;
    }

    setIsAnalyzing(true);
    setProcessingProgress(0);
    
    try {
      // Step 1: Process purchase data
      setProcessingProgress(10);
      const purchaseData = await processPurchaseData(purchaseFiles);
      
      // Step 2: Process catalog data if provided
      setProcessingProgress(20);
      const catalogData = catalogFiles.length > 0 ? await processCatalogData(catalogFiles) : [];
      
      // Step 3: Build pivot table
      setProcessingProgress(30);
      const pivotBuilder = new PivotTableBuilder(
        purchaseData, 
        orphanNDCs, 
        voluntaryPricing, 
        reimbursementMappings
      );
      
      const pivot = await pivotBuilder.buildPivotTable((progress) => {
        setProcessingProgress(30 + (progress * 0.4)); // 30-70%
      });
      
      setPivotData(pivot);
      setProcessingProgress(80);
      
      // Step 4: Calculate scenarios from pivot data
      const analysisResults = pivotBuilder.calculateScenarioImpacts(pivot, catalogData, fteAdjustment);
      setProcessingProgress(90);
      
      setResults(analysisResults);
      setProcessingProgress(100);
      
      // Switch to results tab
      setActiveTab('results');
      
      toast({
        title: "Analysis Complete",
        description: `Processed ${purchaseData.length} records into ${pivot.length} pivot entries across ${analysisResults.siteAnalysis.length} sites.`,
      });
    } catch (error) {
      toast({
        title: "Analysis Failed",
        description: "There was an error processing your data. Please check your files and try again.",
        variant: "destructive",
      });
    } finally {
      setIsAnalyzing(false);
      setProcessingProgress(0);
    }
  };

  const handlePivotExport = (format: 'excel' | 'pdf') => {
    // Mock export functionality
    toast({
      title: "Export Started",
      description: `Exporting pivot table to ${format.toUpperCase()}...`,
    });
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="bg-card border-b border-border shadow-sm">
        <div className="container mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="bg-primary/10 p-2 rounded-lg">
                <Calculator className="h-6 w-6 text-primary" />
              </div>
              <div>
                <h1 className="text-2xl font-bold">340B Impact Analyzer Pro</h1>
                <p className="text-muted-foreground">Advanced pivot analysis with reimbursement tracking for 300k+ records</p>
              </div>
            </div>
            <Badge variant="secondary" className="font-mono">
              v2.0.0
            </Badge>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-6 py-8">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="setup" className="flex items-center gap-2">
              <Settings className="h-4 w-4" />
              Setup
            </TabsTrigger>
            <TabsTrigger value="pivot" className="flex items-center gap-2" disabled={pivotData.length === 0}>
              <Database className="h-4 w-4" />
              Pivot Table
            </TabsTrigger>
            <TabsTrigger value="results" className="flex items-center gap-2" disabled={!results}>
              <BarChart3 className="h-4 w-4" />
              Analysis
            </TabsTrigger>
            <TabsTrigger value="config" className="flex items-center gap-2">
              <Settings className="h-4 w-4" />
              Configuration
            </TabsTrigger>
          </TabsList>

          {/* Setup Tab */}
          <TabsContent value="setup" className="space-y-6">
            {/* File Upload Section */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <FileUpload
                title="Purchase Detail Files"
                description="Upload CSV/XLSX files with columns: A=Date, D=NDC, E=Drug Name, F=Quantity, G=Account Type, H=Unit Price, I=Extended Cost. Supports up to 300,000 rows per file."
                acceptedTypes={['.csv', '.xlsx', '.xls']}
                multiple={true}
                onFilesChange={setPurchaseFiles}
              />
              
              <OrphanDrugInput onNDCsChange={setOrphanNDCs} />
              
              <FileUpload
                title="Catalog Files (Optional)"
                description="Upload Macro Helix or Wholesaler catalog files to supplement missing GPO prices. Column A should contain NDCs."
                acceptedTypes={['.csv', '.xlsx', '.xls']}
                multiple={true}
                onFilesChange={setCatalogFiles}
              />
            </div>

            {/* FTE Adjustment */}
            <Card className="p-6">
              <h3 className="text-lg font-semibold mb-2">FTE Cost Adjustment</h3>
              <p className="text-muted-foreground mb-4">Enter percentage increase for RRC scenario due to FTE requirements</p>
              <div className="flex items-center gap-4">
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    value={fteAdjustment}
                    onChange={(e) => setFteAdjustment(Number(e.target.value))}
                    className="w-20 px-3 py-2 border border-border rounded-md text-sm"
                    placeholder="0"
                    min="0"
                    max="100"
                    step="0.1"
                  />
                  <span className="text-sm font-medium">%</span>
                </div>
                <span className="text-sm text-muted-foreground">
                  FTE adjustment will be applied to RRC spend calculations
                </span>
              </div>
            </Card>

            {/* Analysis Controls */}
            <Card className="p-6">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-6">
                  <div className="flex items-center gap-2">
                    <FileSpreadsheet className="h-5 w-5 text-muted-foreground" />
                    <span className="font-medium">{purchaseFiles.length} purchase files</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Pill className="h-5 w-5 text-muted-foreground" />
                    <span className="font-medium">{orphanNDCs.length} orphan NDCs</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <FileSpreadsheet className="h-5 w-5 text-muted-foreground" />
                    <span className="font-medium">{catalogFiles.length} catalog files</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Settings className="h-5 w-5 text-muted-foreground" />
                    <span className="font-medium">{voluntaryPricing.length} voluntary prices</span>
                  </div>
                </div>
                
                <Button 
                  onClick={runAnalysis} 
                  disabled={isAnalyzing || purchaseFiles.length === 0}
                  className="min-w-32"
                >
                  {isAnalyzing ? (
                    <>Processing...</>
                  ) : (
                    <>
                      <Play className="h-4 w-4 mr-2" />
                      Run Analysis
                    </>
                  )}
                </Button>
              </div>

              {isAnalyzing && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-sm">
                    <span>Processing data...</span>
                    <span>{processingProgress.toFixed(0)}%</span>
                  </div>
                  <Progress value={processingProgress} className="h-2" />
                </div>
              )}
              
              {purchaseFiles.length === 0 && (
                <div className="mt-4 p-4 bg-warning-light rounded-lg border border-warning/20">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-warning" />
                    <span className="text-sm font-medium text-warning">
                      Upload purchase detail files to get started
                    </span>
                  </div>
                </div>
              )}
            </Card>

            {/* Info Section */}
            {(!results || !results.siteAnalysis || results.siteAnalysis.length === 0) && (
              <Card className="p-8 text-center">
                <div className="max-w-2xl mx-auto">
                  <div className="bg-primary/10 p-4 rounded-full w-16 h-16 flex items-center justify-center mx-auto mb-4">
                    <Database className="h-8 w-8 text-primary" />
                  </div>
                  <h3 className="text-xl font-semibold mb-2">Advanced 340B Impact Analysis</h3>
                  <p className="text-muted-foreground mb-6">
                    Process up to 300k records with pivot table analysis, voluntary 340B pricing tracking, 
                    and CMS reimbursement integration. Upload your data to generate comprehensive impact reports.
                  </p>
                  
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-left">
                    <div className="bg-card p-4 rounded-lg border">
                      <h4 className="font-semibold text-primary mb-2">Pivot Analysis</h4>
                      <p className="text-sm text-muted-foreground">
                        Automatically group and aggregate purchase data by site, NDC, and account type for accurate calculations.
                      </p>
                    </div>
                    <div className="bg-card p-4 rounded-lg border">
                      <h4 className="font-semibold text-medical mb-2">Voluntary 340B</h4>
                      <p className="text-sm text-muted-foreground">
                        Track orphan drugs with manufacturer voluntary 340B pricing to ensure accurate cost projections.
                      </p>
                    </div>
                    <div className="bg-card p-4 rounded-lg border">
                      <h4 className="font-semibold text-destructive mb-2">CMS Integration</h4>
                      <p className="text-sm text-muted-foreground">
                        Map NDCs to HCPCS/CPT/J/Q codes with Medicare reimbursement rates for comprehensive analysis.
                      </p>
                    </div>
                  </div>
                </div>
              </Card>
            )}
          </TabsContent>

          {/* Pivot Table Tab */}
          <TabsContent value="pivot" className="space-y-6">
            {pivotData.length > 0 && (
              <PivotTable data={pivotData} onExport={handlePivotExport} />
            )}
          </TabsContent>

          {/* Results Tab */}
          <TabsContent value="results" className="space-y-6">
            {results && results.siteAnalysis && results.siteAnalysis.length > 0 && (
              <AnalysisResults results={results} />
            )}
          </TabsContent>

          {/* Configuration Tab */}
          <TabsContent value="config" className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <VoluntaryPricingManager onPricingChange={setVoluntaryPricing} />
              <ReimbursementManager onMappingChange={setReimbursementMappings} />
            </div>
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}