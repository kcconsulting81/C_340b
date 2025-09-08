// src/modules/eagleEye/utils/csv.ts
import Papa from 'papaparse';

export function parseCsvStream(file: File, onProgress: (percent: number) => void, onComplete: (rows: any[]) => void) {
  let rowCount = 0;
  let rows: any[] = [];
  Papa.parse(file, {
    header: true,
    skipEmptyLines: true,
    worker: true,
    step: (results, parser) => {
      rows.push(results.data);
      rowCount++;
      if (rowCount % 100 === 0) {
        onProgress(rowCount);
      }
    },
    complete: () => {
      onComplete(rows);
    }
  });
}
