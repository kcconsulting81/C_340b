interface RawPurchaseRecord {
  date: string;
  ndc: string;
  drugName: string;
  quantity: number;
  accountType: '340B' | 'GPO' | 'WAC';
  unitPrice: number;
  extendedCost: number;
  site: string;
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

export class PivotTableBuilder {
  private data: RawPurchaseRecord[] = [];
  private orphanNDCs: Set<string> = new Set();
  private voluntaryPricing: Map<string, VoluntaryPricing> = new Map();
  private reimbursementMappings: Map<string, ReimbursementMapping> = new Map();

  constructor(
    rawData: RawPurchaseRecord[],
    orphanList: string[],
    voluntaryPricingList: VoluntaryPricing[] = [],
    reimbursementList: ReimbursementMapping[] = []
  ) {
    this.data = rawData;
    this.orphanNDCs = new Set(orphanList);
    
    // Build voluntary pricing lookup
    voluntaryPricingList.forEach(vp => {
      this.voluntaryPricing.set(vp.ndc, vp);
    });
    
    // Build reimbursement lookup
    reimbursementList.forEach(rm => {
      this.reimbursementMappings.set(rm.ndc, rm);
    });
  }

  private normalizeNDC(ndc: string): string {
    return ndc.replace(/\D/g, '').padStart(11, '0');
  }

  /**
   * Build pivot table from raw purchase data
   * Groups by Site, NDC, Drug Name, Account Type
   * Aggregates Quantity, Price, and Spend
   */
  buildPivotTable(
    onProgress?: (progress: number) => void
  ): Promise<PivotData[]> {
    return new Promise((resolve) => {
      // Use setTimeout to make this async and allow for progress reporting
      setTimeout(() => {
        const pivotMap = new Map<string, {
          site: string;
          ndc: string;
          drugName: string;
          accountType: '340B' | 'GPO' | 'WAC';
          quantities: number[];
          prices: number[];
          totalSpend: number;
        }>();

        // First pass: Group and aggregate data
        this.data.forEach((record, index) => {
          if (onProgress && index % 1000 === 0) {
            onProgress((index / this.data.length) * 50); // First 50% for grouping
          }

          const normalizedNDC = this.normalizeNDC(record.ndc);
          const key = `${record.site}|${normalizedNDC}|${record.accountType}`;
          
          if (!pivotMap.has(key)) {
            pivotMap.set(key, {
              site: record.site,
              ndc: normalizedNDC,
              drugName: record.drugName,
              accountType: record.accountType,
              quantities: [],
              prices: [],
              totalSpend: 0,
            });
          }
          
          const pivot = pivotMap.get(key)!;
          pivot.quantities.push(record.quantity);
          pivot.prices.push(record.unitPrice);
          pivot.totalSpend += record.extendedCost;
        });

        // Second pass: Calculate averages and build final pivot data
        const pivotData: PivotData[] = [];
        const pivotEntries = Array.from(pivotMap.entries());

        pivotEntries.forEach(([key, pivot], index) => {
          if (onProgress && index % 100 === 0) {
            onProgress(50 + (index / pivotEntries.length) * 50); // Second 50% for processing
          }

          const totalQuantity = pivot.quantities.reduce((sum, q) => sum + q, 0);
          const averagePrice = pivot.prices.reduce((sum, p) => sum + p, 0) / pivot.prices.length;
          
          const isOrphan = this.orphanNDCs.has(pivot.ndc);
          const hasVoluntary340B = this.voluntaryPricing.has(pivot.ndc);
          const reimbursement = this.reimbursementMappings.get(pivot.ndc);
          
          const reimbursementCodes = reimbursement ? [
            ...reimbursement.hcpcsCodes,
            ...reimbursement.cptCodes,
            ...reimbursement.jCodes,
            ...reimbursement.qCodes,
          ] : [];

          pivotData.push({
            site: pivot.site,
            ndc: pivot.ndc,
            drugName: pivot.drugName,
            accountType: pivot.accountType,
            totalQuantity,
            averagePrice,
            totalSpend: pivot.totalSpend,
            isOrphan,
            hasVoluntary340B,
            reimbursementCodes,
            reimbursementAmount: reimbursement?.medicareReimbursement,
          });
        });

        if (onProgress) onProgress(100);
        resolve(pivotData);
      }, 0);
    });
  }

  /**
   * Calculate scenario impacts from pivot data
   */
  calculateScenarioImpacts(
    pivotData: PivotData[],
    catalogData: { ndc: string; gpoPrice: number }[] = [],
    fteAdjustment: number = 0
  ) {
    // Build GPO price lookup from pivot data and catalog
    const gpoPrices = new Map<string, number>();
    const gpoDataPoints = new Map<string, { total: number; count: number }>();
    
    // First, collect all GPO prices for averaging
    pivotData.forEach(item => {
      if (item.accountType === 'GPO') {
        const existing = gpoDataPoints.get(item.ndc) || { total: 0, count: 0 };
        // Weight by quantity to get volume-weighted average
        gpoDataPoints.set(item.ndc, {
          total: existing.total + (item.averagePrice * item.totalQuantity),
          count: existing.count + item.totalQuantity
        });
      }
    });
    
    // Calculate weighted average GPO prices
    gpoDataPoints.forEach((data, ndc) => {
      gpoPrices.set(ndc, data.total / data.count);
    });
    
    // Fill in missing prices from catalog
    catalogData.forEach(catalog => {
      const normalizedNDC = this.normalizeNDC(catalog.ndc);
      if (!gpoPrices.has(normalizedNDC)) {
        gpoPrices.set(normalizedNDC, catalog.gpoPrice);
      }
    });
    
    // Calculate overall average GPO price as fallback
    const allGPOPrices = Array.from(gpoPrices.values());
    const overallGPOAvg = allGPOPrices.length > 0 
      ? allGPOPrices.reduce((sum, price) => sum + price, 0) / allGPOPrices.length 
      : 25;

    const siteResults = new Map<string, any>();
    let orphanImpact = 0;
    let nonOrphanImpact = 0;
    const ndcImpacts = new Map<string, { ndc: string; drugName: string; impact: number; isOrphan: boolean }>();

    // Track DSH breakdown by account type for debugging
    const dshBreakdown = { '340B': 0, 'GPO': 0, 'WAC': 0 };
    const rrcBreakdown = { '340B': 0, 'GPO': 0 };

    pivotData.forEach(item => {
      const site = item.site;
      const gpoPrice = gpoPrices.get(item.ndc) || overallGPOAvg;
      
      // Check for voluntary 340B pricing
      const voluntaryPricing = this.voluntaryPricing.get(item.ndc);
      const effectivePrice = voluntaryPricing ? voluntaryPricing.voluntary340BPrice : gpoPrice;

      if (!siteResults.has(site)) {
        siteResults.set(site, {
          site,
          dshSpend: 0,
          rrcSpend: 0,
          exitSpend: 0,
        });
      }

      const siteData = siteResults.get(site);

      // DSH Spend - use pivot total spend as-is
      siteData.dshSpend += item.totalSpend;
      dshBreakdown[item.accountType] += item.totalSpend;

      // RRC Spend calculations
      let rrcCost = item.totalSpend;
      let rrcAccountType = item.accountType;
      
      if (item.isOrphan && !item.hasVoluntary340B) {
        // Orphan NDCs without voluntary pricing → recalculate at GPO price
        rrcCost = gpoPrice * item.totalQuantity;
        rrcAccountType = 'GPO';
      } else if (item.isOrphan && item.hasVoluntary340B) {
        // Orphan NDCs with voluntary pricing → use voluntary price
        rrcCost = effectivePrice * item.totalQuantity;
        rrcAccountType = '340B';
      } else if (item.accountType === 'WAC') {
        // WAC purchases → recalculate at GPO price
        rrcCost = gpoPrice * item.totalQuantity;
        rrcAccountType = 'GPO';
      }
      // 340B and GPO purchases remain as-is for non-orphans
      
      siteData.rrcSpend += rrcCost;
      rrcBreakdown[rrcAccountType === 'WAC' ? 'GPO' : rrcAccountType] += rrcCost;

      // Exit Spend - all NDCs at GPO price (unless voluntary 340B available)
      const exitCost = (item.hasVoluntary340B ? effectivePrice : gpoPrice) * item.totalQuantity;
      siteData.exitSpend += exitCost;

      // Track impacts for breakdowns
      const rrcImpactForItem = rrcCost - item.totalSpend;
      if (item.isOrphan) {
        orphanImpact += rrcImpactForItem;
      } else {
        nonOrphanImpact += rrcImpactForItem;
      }

      // Track NDC-level impacts
      const existing = ndcImpacts.get(item.ndc) || { 
        ndc: item.ndc, 
        drugName: item.drugName, 
        impact: 0, 
        isOrphan: item.isOrphan 
      };
      ndcImpacts.set(item.ndc, {
        ...existing,
        impact: existing.impact + rrcImpactForItem,
      });
    });

    // Apply FTE adjustment to RRC spend
    const fteMultiplier = 1 + (fteAdjustment / 100);

    // Debug logging
    console.log('DSH Breakdown:', dshBreakdown);
    console.log('RRC Breakdown:', rrcBreakdown);
    console.log('Total DSH:', Object.values(dshBreakdown).reduce((sum, val) => sum + val, 0));
    console.log('Total RRC (before FTE):', Object.values(rrcBreakdown).reduce((sum, val) => sum + val, 0));

    // Calculate site-level impacts
    const siteAnalysis = Array.from(siteResults.values()).map(site => ({
      ...site,
      rrcSpend: site.rrcSpend * fteMultiplier,
      rrcImpact: (site.rrcSpend * fteMultiplier) - site.dshSpend,
      exitImpact: site.exitSpend - site.dshSpend,
    }));

    // Get top 20 NDCs by impact
    const topNDCs = Array.from(ndcImpacts.values())
      .sort((a, b) => Math.abs(b.impact) - Math.abs(a.impact))
      .slice(0, 20);

    return {
      siteAnalysis,
      breakdowns: {
        orphanImpact: orphanImpact * fteMultiplier,
        nonOrphanImpact: nonOrphanImpact * fteMultiplier,
        topNDCs,
        dshBreakdown,
        rrcBreakdown,
      }
    };
  }
}

export default PivotTableBuilder;