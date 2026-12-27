import "server-only";

export class ImportMappingConflict extends Error {
  constructor() {
    super("Import mapping already exists");
    this.name = "ImportMappingConflict";
  }
}

export class CancelledError extends Error {
  constructor() {
    super("Import cancelled");
    this.name = "CancelledError";
  }
}
