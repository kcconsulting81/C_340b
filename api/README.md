# Commander 340B Reconcile API (Azure Functions)

TypeScript Azure Functions (v4, ESM) API exposing POST /api/reconcile for multi-source record reconciliation.

## Local development
- Prereqs: Node 18+, Azure Functions Core Tools v4, Azurite
- Install deps: from `api/` run `npm install`
- Build: `npm run build`
- Start Azurite (one time): `azurite` (or let an external Azurite run)
- Run Functions host: `npm start`
  - You should see: `reconcile: [POST] http://localhost:7071/api/reconcile`

Sample JSON body:
```
{
  "sources": [
    { "name": "main", "rows": [ {"id": "A1", "qty": 1}, {"id": "B2", "qty": 2} ] },
    { "name": "alt",  "rows": [ {"id": "A1", "qty": 5}, {"id": "C3", "qty": null} ] }
  ],
  "keyField": "id",
  "strategy": "prefer-non-empty"
}
```
Response shape:
```
{
  "stats": { "sources": number, "keys": number, "conflicts": number, "missing": number, "resolved": number },
  "resolvedRows": Array<Record<string, unknown>>
}
```

Notes
- Local auth is set to `anonymous` for convenience. For production, change to `function` auth in `src/reconcile.ts` and use an x-functions-key.
- ESM NodeNext is enabled; keep relative imports with `.js` extensions in compiled outputs.

## Deploy (high-level)
- Create a Function App (Node 18+, Linux recommended) and a Storage Account
- Configure App Settings:
  - `WEBSITE_RUN_FROM_PACKAGE` = 1 (if zip deploy)
  - `FUNCTIONS_WORKER_RUNTIME` = node
- Build locally (`npm run build`), then deploy via your preferred method:
  - VS Code Azure Functions extension
  - Azure CLI zip deploy to the Function App
- Update your Power Platform Custom Connector base URL to the Function App URL

## Project layout
- `src/reconcile.ts` – HTTP-triggered function entry
- `src/reconciler-core.ts` – comparison + resolution helpers
- `host.json`, `local.settings.json` – Functions host config
