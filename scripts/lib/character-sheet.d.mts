export interface SheetGateReason {
  code: string;
  detail: string;
}

export interface BlockedSheet {
  id: string;
  source: string | null;
  reasons: SheetGateReason[];
}

export interface MountedSheet {
  id: string;
  name: string;
  role: string;
  source: string;
  assets: string[];
}

export interface SheetGateResult {
  ok: boolean;
  root: string;
  mounted: MountedSheet[];
  blocked: BlockedSheet[];
  checkedAt: string;
}

export function verifyCharacterSheets(options?: {
  sheetFiles?: string[];
  root?: string;
  now?: Date;
}): SheetGateResult;

export const SHEET_DIR: string;
export const CLAUDIA_SHEET_PATH: string;
export const SCHEMA_VERSION: number;
