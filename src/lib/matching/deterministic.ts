import { normalizeAddress } from '../normalize/normalizeAddress';

interface EpicLike { hrsa_identifier?: string; addr1:string; city:string; state:string; zip:string; }
interface OpaisEntity { opais_id:string; addr1:string; city:string; state:string; zip:string; org_name:string; }
interface OpaisShip { opais_id:string; addr1:string; city:string; state:string; zip:string; ship_org:string; }

export function buildAddressMaps(entities: OpaisEntity[], ships: OpaisShip[]) {
  const entById = new Map<string,OpaisEntity>();
  const entByAddr = new Map<string,OpaisEntity>();
  const shipByAddrMulti = new Map<string,OpaisShip[]>();
  for (const e of entities) {
    entById.set(e.opais_id, e);
    const key = normalizeAddress(e.addr1,e.city,e.state,e.zip);
    if (!entByAddr.has(key)) entByAddr.set(key,e);
  }
  for (const s of ships) {
    const key = normalizeAddress(s.addr1,s.city,s.state,s.zip);
    if (!shipByAddrMulti.has(key)) shipByAddrMulti.set(key,[]);
    shipByAddrMulti.get(key)!.push(s);
  }
  return { entById, entByAddr, shipByAddrMulti };
}

export function linkOpais(epicRow: EpicLike, maps: ReturnType<typeof buildAddressMaps>) {
  if (epicRow.hrsa_identifier) {
    const direct = maps.entById.get(epicRow.hrsa_identifier);
    if (direct) return { match: direct, method: 'hrsa_id' };
  }
  const addrKey = normalizeAddress(epicRow.addr1, epicRow.city, epicRow.state, epicRow.zip);
  const ent = maps.entByAddr.get(addrKey);
  if (ent) return { match: ent, method: 'entity_address' };
  const ships = maps.shipByAddrMulti.get(addrKey);
  if (ships && ships.length) return { match: ships[0], method: ships.length>1? 'ship_address_multi':'ship_address' };
  return { match: null, method: 'none' };
}
