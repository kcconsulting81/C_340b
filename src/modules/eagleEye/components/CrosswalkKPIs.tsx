// src/modules/eagleEye/components/CrosswalkKPIs.tsx
import React from 'react';
import { Link } from 'react-router-dom';
import { Provider, Site, Purchase, CatalogItem, Restriction } from '../types/domain';

interface CrosswalkKPIsProps {
  providers: Provider[];
  sites: Site[];
  purchases: Purchase[];
  catalog: CatalogItem[];
  restrictions: Restriction[];
}

export const CrosswalkKPIs: React.FC<CrosswalkKPIsProps> = ({ providers, sites, purchases, catalog, restrictions }) => {
  // Example KPIs
  const totalProviders = providers.length;
  const totalSites = sites.length;
  const totalPurchases = purchases.length;
  const totalCatalog = catalog.length;
  const totalRestrictions = restrictions.length;

  // Example: % of providers with NPI
  const providersWithNPI = providers.filter(p => p.npi && p.npi.length === 10).length;
  const percentProvidersWithNPI = totalProviders > 0 ? Math.round((providersWithNPI / totalProviders) * 100) : 0;

  // Example: % of sites eligible
  const eligibleSites = sites.filter(s => s.status === 'eligible').length;
  const percentEligibleSites = totalSites > 0 ? Math.round((eligibleSites / totalSites) * 100) : 0;

  // Example: Purchases with valid NDC
  const validPurchases = purchases.filter(p => p.ndc11 && p.ndc11.length === 11).length;
  const percentValidPurchases = totalPurchases > 0 ? Math.round((validPurchases / totalPurchases) * 100) : 0;

    return (
      <>
        <div className="mb-4">
          <Link to="/" className="text-blue-600 hover:underline font-semibold">← Back to Main</Link>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
          <div className="bg-blue-50 rounded p-3 text-center">
            <div className="text-2xl font-bold">{totalProviders}</div>
            <div className="text-xs">Providers</div>
            <div className="text-green-700">{percentProvidersWithNPI}% with NPI</div>
          </div>
          <div className="bg-green-50 rounded p-3 text-center">
            <div className="text-2xl font-bold">{totalSites}</div>
            <div className="text-xs">Sites</div>
            <div className="text-green-700">{percentEligibleSites}% eligible</div>
          </div>
          <div className="bg-yellow-50 rounded p-3 text-center">
            <div className="text-2xl font-bold">{totalPurchases}</div>
            <div className="text-xs">Purchases</div>
            <div className="text-green-700">{percentValidPurchases}% valid NDC</div>
          </div>
          <div className="bg-purple-50 rounded p-3 text-center">
            <div className="text-2xl font-bold">{totalCatalog}</div>
            <div className="text-xs">Catalog Items</div>
          </div>
          <div className="bg-red-50 rounded p-3 text-center col-span-2 md:col-span-1">
            <div className="text-2xl font-bold">{totalRestrictions}</div>
            <div className="text-xs">Restrictions</div>
          </div>
        </div>
      </>
    );
};
