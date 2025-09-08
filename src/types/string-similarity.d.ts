declare module 'string-similarity' {
  export function compareTwoStrings(a: string, b: string): number;

  export interface Rating {
    target: string;
    rating: number;
  }

  export interface BestMatch {
    ratings: Rating[];
    bestMatch: Rating;
    bestMatchIndex: number;
  }

  export function findBestMatch(mainString: string, targetStrings: string[]): BestMatch;
}
