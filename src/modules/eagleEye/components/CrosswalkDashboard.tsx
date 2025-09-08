// src/modules/eagleEye/components/CrosswalkDashboard.tsx
import React from 'react';
import { Card } from '@/components/common/Card';
import { Badge } from '@/components/common/Badge';
import { Provider, Site, Purchase, CatalogItem, Restriction } from '../types/domain';

interface CrosswalkDashboardProps {
  providers: Provider[];
  sites: Site[];
  purchases: Purchase[];
  catalog: CatalogItem[];
  restrictions: Restriction[];
}

export const CrosswalkDashboard: React.FC<CrosswalkDashboardProps> = ({ providers, sites, purchases, catalog, restrictions }) => {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <Card title="Providers">
        <Badge color="primary">{providers.length} total</Badge>
      </Card>
      <Card title="Sites">
        <Badge color="primary">{sites.length} total</Badge>
      </Card>
      <Card title="Purchases">
        <Badge color="primary">{purchases.length} total</Badge>
      </Card>
      <Card title="Catalog Items">
        <Badge color="primary">{catalog.length} total</Badge>
      </Card>
      <Card title="Restrictions">
        <Badge color="warning">{restrictions.length} total</Badge>
      </Card>
    </div>
  );
};
