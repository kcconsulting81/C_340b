import { useState, useMemo } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Search, Filter, Download, Eye, EyeOff } from 'lucide-react';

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

interface PivotTableProps {
  data: PivotData[];
  onExport: (format: 'excel' | 'pdf') => void;
}

export function PivotTable({ data, onExport }: PivotTableProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [siteFilter, setSiteFilter] = useState('');
  const [showOrphanOnly, setShowOrphanOnly] = useState(false);
  const [sortBy, setSortBy] = useState<keyof PivotData>('totalSpend');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');

  const filteredData = useMemo(() => {
    return data
      .filter(item => {
        const matchesSearch = searchTerm === '' || 
          item.drugName.toLowerCase().includes(searchTerm.toLowerCase()) ||
          item.ndc.includes(searchTerm);
        const matchesSite = siteFilter === '' || item.site === siteFilter;
        const matchesOrphan = !showOrphanOnly || item.isOrphan;
        
        return matchesSearch && matchesSite && matchesOrphan;
      })
      .sort((a, b) => {
        const aVal = a[sortBy];
        const bVal = b[sortBy];
        
        if (typeof aVal === 'string' && typeof bVal === 'string') {
          return sortDirection === 'asc' ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
        }
        
        if (typeof aVal === 'number' && typeof bVal === 'number') {
          return sortDirection === 'asc' ? aVal - bVal : bVal - aVal;
        }
        
        return 0;
      });
  }, [data, searchTerm, siteFilter, showOrphanOnly, sortBy, sortDirection]);

  const uniqueSites = useMemo(() => {
    return Array.from(new Set(data.map(item => item.site)));
  }, [data]);

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2,
    }).format(amount);
  };

  const handleSort = (column: keyof PivotData) => {
    if (sortBy === column) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(column);
      setSortDirection('desc');
    }
  };

  const getSortIcon = (column: keyof PivotData) => {
    if (sortBy !== column) return '↕️';
    return sortDirection === 'asc' ? '↑' : '↓';
  };

  const totals = useMemo(() => {
    return filteredData.reduce((acc, item) => ({
      totalQuantity: acc.totalQuantity + item.totalQuantity,
      totalSpend: acc.totalSpend + item.totalSpend,
      averagePrice: acc.totalSpend / acc.totalQuantity || 0,
    }), { totalQuantity: 0, totalSpend: 0, averagePrice: 0 });
  }, [filteredData]);

  return (
    <Card className="p-6">
      <div className="flex items-center justify-between mb-6">
        <h3 className="text-lg font-semibold">Purchase Data Pivot Table</h3>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => onExport('excel')}>
            <Download className="h-4 w-4 mr-2" />
            Excel
          </Button>
          <Button variant="outline" size="sm" onClick={() => onExport('pdf')}>
            <Download className="h-4 w-4 mr-2" />
            PDF
          </Button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-4 mb-6">
        <div className="flex items-center gap-2">
          <Search className="h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search drug name or NDC..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-64"
          />
        </div>
        
        <select
          value={siteFilter}
          onChange={(e) => setSiteFilter(e.target.value)}
          className="px-3 py-2 border border-border rounded-md text-sm"
        >
          <option value="">All Sites</option>
          {uniqueSites.map(site => (
            <option key={site} value={site}>{site}</option>
          ))}
        </select>

        <Button
          variant={showOrphanOnly ? "default" : "outline"}
          size="sm"
          onClick={() => setShowOrphanOnly(!showOrphanOnly)}
        >
          {showOrphanOnly ? <Eye className="h-4 w-4 mr-2" /> : <EyeOff className="h-4 w-4 mr-2" />}
          Orphan Only
        </Button>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-3 gap-4 mb-6">
        <div className="bg-muted/30 p-4 rounded-lg">
          <div className="text-sm text-muted-foreground">Total Records</div>
          <div className="text-2xl font-bold">{filteredData.length.toLocaleString()}</div>
        </div>
        <div className="bg-muted/30 p-4 rounded-lg">
          <div className="text-sm text-muted-foreground">Total Quantity</div>
          <div className="text-2xl font-bold">{totals.totalQuantity.toLocaleString()}</div>
        </div>
        <div className="bg-muted/30 p-4 rounded-lg">
          <div className="text-sm text-muted-foreground">Total Spend</div>
          <div className="text-2xl font-bold">{formatCurrency(totals.totalSpend)}</div>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto max-h-96 border rounded-lg">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/50">
              <TableHead onClick={() => handleSort('site')} className="cursor-pointer">
                Site {getSortIcon('site')}
              </TableHead>
              <TableHead onClick={() => handleSort('ndc')} className="cursor-pointer">
                NDC {getSortIcon('ndc')}
              </TableHead>
              <TableHead onClick={() => handleSort('drugName')} className="cursor-pointer">
                Drug Name {getSortIcon('drugName')}
              </TableHead>
              <TableHead onClick={() => handleSort('accountType')} className="cursor-pointer">
                Account {getSortIcon('accountType')}
              </TableHead>
              <TableHead onClick={() => handleSort('totalQuantity')} className="cursor-pointer text-right">
                Quantity {getSortIcon('totalQuantity')}
              </TableHead>
              <TableHead onClick={() => handleSort('averagePrice')} className="cursor-pointer text-right">
                Avg Price {getSortIcon('averagePrice')}
              </TableHead>
              <TableHead onClick={() => handleSort('totalSpend')} className="cursor-pointer text-right">
                Total Spend {getSortIcon('totalSpend')}
              </TableHead>
              <TableHead>Flags</TableHead>
              <TableHead>Reimbursement</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredData.map((item, index) => (
              <TableRow key={index} className="hover:bg-muted/20">
                <TableCell className="font-medium">{item.site}</TableCell>
                <TableCell className="font-mono text-sm">{item.ndc}</TableCell>
                <TableCell className="max-w-48 truncate">{item.drugName}</TableCell>
                <TableCell>
                  <Badge variant={
                    item.accountType === '340B' ? 'default' :
                    item.accountType === 'GPO' ? 'secondary' : 'outline'
                  }>
                    {item.accountType}
                  </Badge>
                </TableCell>
                <TableCell className="text-right font-mono">{item.totalQuantity.toLocaleString()}</TableCell>
                <TableCell className="text-right font-mono">{formatCurrency(item.averagePrice)}</TableCell>
                <TableCell className="text-right font-mono font-semibold">{formatCurrency(item.totalSpend)}</TableCell>
                <TableCell>
                  <div className="flex gap-1">
                    {item.isOrphan && <Badge variant="destructive" className="text-xs">Orphan</Badge>}
                    {item.hasVoluntary340B && <Badge variant="default" className="text-xs">Vol 340B</Badge>}
                  </div>
                </TableCell>
                <TableCell>
                  <div className="text-xs">
                    {item.reimbursementCodes.length > 0 && (
                      <div>
                        <div className="font-mono">{item.reimbursementCodes.join(', ')}</div>
                        {item.reimbursementAmount && (
                          <div className="text-muted-foreground">{formatCurrency(item.reimbursementAmount)}</div>
                        )}
                      </div>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </Card>
  );
}