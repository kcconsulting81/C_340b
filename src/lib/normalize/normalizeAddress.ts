const USPS = new Map<string,string>([
  [' ST ', ' STREET '], [' AVE ', ' AVENUE '], [' RD ', ' ROAD '],
  [' BLVD ', ' BOULEVARD '], [' HWY ', ' HIGHWAY '], [' LN ', ' LANE '],
  [' DR ', ' DRIVE '], [' STE ', ' '], [' SUITE ', ' ']
]);

function clean(s: string) {
  return ` ${ (s||'').toUpperCase().replace(/[^\w\s]/g,' ').replace(/\s+/g,' ') } `;
}

export function normalizeAddress(addr1: string, city: string, state: string, zip: string) {
  let a = clean(addr1);
  USPS.forEach((v,k)=> { a = a.split(k).join(v); });
  const c = clean(city).trim();
  const st = clean(state).trim();
  const z5 = (zip||'').toString().slice(0,5);
  return `${a.trim()}|${c}|${st}|${z5}`;
}
