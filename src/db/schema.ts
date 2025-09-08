// SQLite schema setup for contract pharmacy financial reporting
// Replace with better-sqlite3 or your preferred DB library

export const schemaStatements = [
  `CREATE TABLE IF NOT EXISTS receivables (
    id TEXT PRIMARY KEY,
    date TEXT,
    ndc TEXT,
    drugName TEXT,
    revenue REAL,
    cost REAL,
    fees REAL,
    adjustments REAL,
    location TEXT,
    provider TEXT,
    status TEXT DEFAULT 'active' -- active, closed, replenished
  );`,
  `CREATE TABLE IF NOT EXISTS adjustments (
    id TEXT PRIMARY KEY,
    type TEXT,
    date TEXT,
    amount REAL,
    description TEXT
  );`,
  `CREATE TABLE IF NOT EXISTS catalog (
    ndc TEXT PRIMARY KEY,
    drugName TEXT,
    manufacturer TEXT,
    cost REAL,
    packageSize TEXT
  );`,
  `CREATE TABLE IF NOT EXISTS encounters (
    id TEXT PRIMARY KEY,
    patientId TEXT,
    encounterDate TEXT,
    location TEXT,
    provider TEXT,
    insurance TEXT,
    prescriptionId TEXT,
    pdfPath TEXT -- for PDF reference
  );`
];

// Example: Initialize schema (better-sqlite3)
// import Database from 'better-sqlite3';
// const db = new Database('financial.db');
// schemaStatements.forEach(stmt => db.prepare(stmt).run());
