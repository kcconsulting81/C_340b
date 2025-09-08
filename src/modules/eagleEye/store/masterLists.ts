// src/modules/eagleEye/store/masterLists.ts
import { Provider } from '../types/domain';
import { Site } from '../types/domain';
import { Purchase } from '../types/domain';
import { CatalogItem } from '../types/domain';
import { Restriction } from '../types/domain';

export interface MasterLists {
  providers: Provider[];
  sites: Site[];
  purchases: Purchase[];
  catalog: CatalogItem[];
  restrictions: Restriction[];
}

export const masterLists: MasterLists = {
  providers: [],
  sites: [],
  purchases: [],
  catalog: [],
  restrictions: [],
};

export function setMasterLists(lists: Partial<MasterLists>) {
  if (lists.providers) masterLists.providers = lists.providers;
  if (lists.sites) masterLists.sites = lists.sites;
  if (lists.purchases) masterLists.purchases = lists.purchases;
  if (lists.catalog) masterLists.catalog = lists.catalog;
  if (lists.restrictions) masterLists.restrictions = lists.restrictions;
}
