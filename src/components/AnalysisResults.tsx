import { useState } from 'react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { TrendingUp, TrendingDown, Download, BarChart3, PieChart } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart as RBarChart,
  Bar,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
} from 'recharts';

interface AnalysisData {
  site: string;
  dshSpend: number;
  rrcSpend: number;
  exitSpend: number;
  rrcImpact: number;
  exitImpact: number;
}

interface BreakdownData {
  orphanImpact: number;
  nonOrphanImpact: number;
  topNDCs: Array<{
    ndc: string;
    drugName: string;
    impact: number;
    isOrphan: boolean;
  }>;
}

interface AnalysisResultsProps {
  results: {
    siteAnalysis: AnalysisData[];
    breakdowns: BreakdownData;
  };
}

export function AnalysisResults({ results }: AnalysisResultsProps) {
  const { siteAnalysis, breakdowns } = results;
  const [showChart, setShowChart] = useState(true);
  
  const totalResults = siteAnalysis.reduce((acc, site) => ({
    site: 'Total',
    dshSpend: acc.dshSpend + site.dshSpend,
    rrcSpend: acc.rrcSpend + site.rrcSpend,
    exitSpend: acc.exitSpend + site.exitSpend,
    rrcImpact: acc.rrcImpact + site.rrcImpact,
    exitImpact: acc.exitImpact + site.exitImpact,
  }), { site: 'Total', dshSpend: 0, rrcSpend: 0, exitSpend: 0, rrcImpact: 0, exitImpact: 0 });

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(amount);
  };

  const formatPercent = (current: number, base: number) => {
    if (base === 0) return '0%';
    return `${((current - base) / base * 100).toFixed(1)}%`;
  };

  const getImpactColor = (impact: number) => {
    if (impact > 0) return 'text-destructive';
    if (impact < 0) return 'text-success';
    return 'text-muted-foreground';
  };

  const getImpactIcon = (impact: number) => {
    if (impact > 0) return <TrendingUp className="h-4 w-4" />;
    if (impact < 0) return <TrendingDown className="h-4 w-4" />;
    return null;
  };

  return (
    <div className="space-y-6">
      {/* Summary Table */}
      <Card className="p-6">
        <h3 className="text-lg font-semibold mb-6">340B Impact Summary</h3>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b">
                <th className="text-left p-3 font-semibold">Scenario</th>
                <th className="text-right p-3 font-semibold">Total Spend</th>
                <th className="text-right p-3 font-semibold">Impact vs DSH</th>
                <th className="text-right p-3 font-semibold">% Change</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b hover:bg-muted/30 transition-colors">
                <td className="p-3 font-medium">DSH</td>
                <td className="p-3 text-right font-mono">{formatCurrency(totalResults.dshSpend)}</td>
                <td className="p-3 text-right text-muted-foreground">–</td>
                <td className="p-3 text-right text-muted-foreground">–</td>
              </tr>
              <tr className="border-b hover:bg-muted/30 transition-colors">
                <td className="p-3 font-medium">RRC</td>
                <td className="p-3 text-right font-mono">{formatCurrency(totalResults.rrcSpend)}</td>
                <td className={`p-3 text-right font-mono ${getImpactColor(totalResults.rrcImpact)}`}>
                  <div className="flex items-center justify-end gap-1">
                    {getImpactIcon(totalResults.rrcImpact)}
                    {totalResults.rrcImpact >= 0 ? '+' : ''}{formatCurrency(totalResults.rrcImpact)}
                  </div>
                </td>
                <td className="p-3 text-right">
                  <Badge variant={totalResults.rrcImpact > 0 ? "destructive" : "secondary"}>
                    {formatPercent(totalResults.rrcSpend, totalResults.dshSpend)}
                  </Badge>
                </td>
              </tr>
              <tr className="border-b hover:bg-muted/30 transition-colors">
                <td className="p-3 font-medium">Exit</td>
                <td className="p-3 text-right font-mono">{formatCurrency(totalResults.exitSpend)}</td>
                <td className={`p-3 text-right font-mono ${getImpactColor(totalResults.exitImpact)}`}>
                  <div className="flex items-center justify-end gap-1">
                    {getImpactIcon(totalResults.exitImpact)}
                    {totalResults.exitImpact >= 0 ? '+' : ''}{formatCurrency(totalResults.exitImpact)}
                  </div>
                </td>
                <td className="p-3 text-right">
                  <Badge variant={totalResults.exitImpact > 0 ? "destructive" : "secondary"}>
                    {formatPercent(totalResults.exitSpend, totalResults.dshSpend)}
                  </Badge>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </Card>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">Total DSH Spend</p>
              <p className="text-2xl font-bold text-primary">{formatCurrency(totalResults.dshSpend)}</p>
            </div>
            <div className="bg-primary/10 p-3 rounded-lg">
              <BarChart3 className="h-6 w-6 text-primary" />
            </div>
          </div>
        </Card>

        <Card className="p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">RRC Impact</p>
              <div className="flex items-center gap-2">
                <p className={`text-2xl font-bold ${getImpactColor(totalResults.rrcImpact)}`}>
                  {formatCurrency(Math.abs(totalResults.rrcImpact))}
                </p>
                {getImpactIcon(totalResults.rrcImpact)}
              </div>
            </div>
            <Badge variant={totalResults.rrcImpact > 0 ? "destructive" : "secondary"}>
              {formatPercent(totalResults.rrcSpend, totalResults.dshSpend)}
            </Badge>
          </div>
        </Card>

        <Card className="p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">Exit Impact</p>
              <div className="flex items-center gap-2">
                <p className={`text-2xl font-bold ${getImpactColor(totalResults.exitImpact)}`}>
                  {formatCurrency(Math.abs(totalResults.exitImpact))}
                </p>
                {getImpactIcon(totalResults.exitImpact)}
              </div>
            </div>
            <Badge variant={totalResults.exitImpact > 0 ? "destructive" : "secondary"}>
              {formatPercent(totalResults.exitSpend, totalResults.dshSpend)}
            </Badge>
        </div>
      </Card>

      {/* Orphan vs Non-Orphan Breakdown */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card className="p-6">
          <h3 className="text-lg font-semibold mb-4">Impact by Drug Category</h3>
          <div className="space-y-4">
            <div className="flex items-center justify-between p-3 bg-muted/30 rounded-lg">
              <span className="font-medium">Orphan Drugs</span>
              <div className="flex items-center gap-2">
                <span className={`font-mono ${getImpactColor(breakdowns.orphanImpact)}`}>
                  {formatCurrency(Math.abs(breakdowns.orphanImpact))}
                </span>
                {getImpactIcon(breakdowns.orphanImpact)}
              </div>
            </div>
            <div className="flex items-center justify-between p-3 bg-muted/30 rounded-lg">
              <span className="font-medium">Non-Orphan Drugs</span>
              <div className="flex items-center gap-2">
                <span className={`font-mono ${getImpactColor(breakdowns.nonOrphanImpact)}`}>
                  {formatCurrency(Math.abs(breakdowns.nonOrphanImpact))}
                </span>
                {getImpactIcon(breakdowns.nonOrphanImpact)}
              </div>
            </div>
          </div>
        </Card>

        <Card className="p-6">
          <h3 className="text-lg font-semibold mb-4">Top 5 NDCs by Impact</h3>
          <div className="space-y-2">
            {breakdowns.topNDCs.slice(0, 5).map((ndc, index) => (
              <div key={index} className="flex items-center justify-between p-2 bg-muted/20 rounded text-sm">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs">{ndc.ndc}</span>
                  <span className="truncate max-w-32">{ndc.drugName}</span>
                  {ndc.isOrphan && <Badge variant="outline" className="text-xs">Orphan</Badge>}
                </div>
                <span className={`font-mono ${getImpactColor(ndc.impact)}`}>
                  {formatCurrency(Math.abs(ndc.impact))}
                </span>
              </div>
            ))}
          </div>
        </Card>
      </div>
      </div>

      {/* Site-level Results Table */}
      <Card className="p-6">
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-lg font-semibold">Breakdown by Site</h3>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => setShowChart((s) => !s)}>
              <PieChart className="h-4 w-4 mr-2" />
              {showChart ? 'Table' : 'Charts'}
            </Button>
            <Button variant="outline" size="sm">
              <Download className="h-4 w-4 mr-2" />
              Export
            </Button>
          </div>
        </div>
        {showChart ? (
          <div className="w-full h-[360px]">
            <ResponsiveContainer width="100%" height="100%">
              <RBarChart data={siteAnalysis} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="site" tick={{ fontSize: 12 }} interval={0} angle={0} dx={0} />
                <YAxis tickFormatter={(v) => formatCurrency(v as number)} tick={{ fontSize: 12 }} />
                <Tooltip
                  formatter={(value) => formatCurrency(Number(value))}
                  labelFormatter={(label) => `Site: ${label}`}
                />
                <Legend />
                <Bar dataKey="dshSpend" name="DSH Spend" stackId="a" fill="#3b82f6" />
                <Bar dataKey="rrcSpend" name="RRC Spend" stackId="a" fill="#10b981" />
                <Bar dataKey="exitSpend" name="Exit Spend" stackId="a" fill="#ef4444" />
              </RBarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b">
                  <th className="text-left p-3 font-semibold">Site</th>
                  <th className="text-right p-3 font-semibold">DSH Spend</th>
                  <th className="text-right p-3 font-semibold">RRC Spend</th>
                  <th className="text-right p-3 font-semibold">Exit Spend</th>
                  <th className="text-right p-3 font-semibold">RRC Impact</th>
                  <th className="text-right p-3 font-semibold">Exit Impact</th>
                  <th className="text-right p-3 font-semibold">RRC % Change</th>
                </tr>
              </thead>
              <tbody>
                {siteAnalysis.map((result, index) => (
                  <tr key={index} className="border-b hover:bg-muted/30 transition-colors">
                    <td className="p-3 font-medium">{result.site}</td>
                    <td className="p-3 text-right font-mono">{formatCurrency(result.dshSpend)}</td>
                    <td className="p-3 text-right font-mono">{formatCurrency(result.rrcSpend)}</td>
                    <td className="p-3 text-right font-mono">{formatCurrency(result.exitSpend)}</td>
                    <td className={`p-3 text-right font-mono ${getImpactColor(result.rrcImpact)}`}>
                      <div className="flex items-center justify-end gap-1">
                        {getImpactIcon(result.rrcImpact)}
                        {formatCurrency(Math.abs(result.rrcImpact))}
                      </div>
                    </td>
                    <td className={`p-3 text-right font-mono ${getImpactColor(result.exitImpact)}`}>
                      <div className="flex items-center justify-end gap-1">
                        {getImpactIcon(result.exitImpact)}
                        {formatCurrency(Math.abs(result.exitImpact))}
                      </div>
                    </td>
                    <td className="p-3 text-right">
                      <Badge 
                        variant={result.rrcImpact > 0 ? "destructive" : "secondary"}
                        className="font-mono"
                      >
                        {formatPercent(result.rrcSpend, result.dshSpend)}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}