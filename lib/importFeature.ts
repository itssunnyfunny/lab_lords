export const IMPORT_MAX_PLANNED_MUTATIONS_ENV = "IMPORT_MAX_PLANNED_MUTATIONS" as const;

export class ImportMutationLimitConfigurationError extends Error {
  readonly code = "IMPORT_MUTATION_LIMIT_NOT_CONFIGURED";

  constructor() {
    super("The import mutation safety limit is not configured");
    this.name = "ImportMutationLimitConfigurationError";
  }
}

export function getImportMaxPlannedMutations() {
  const configured = process.env[IMPORT_MAX_PLANNED_MUTATIONS_ENV]?.trim();
  if (!configured || !/^\d+$/.test(configured)) {
    throw new ImportMutationLimitConfigurationError();
  }

  const limit = Number(configured);
  if (!Number.isSafeInteger(limit) || limit <= 0) {
    throw new ImportMutationLimitConfigurationError();
  }

  return limit;
}
