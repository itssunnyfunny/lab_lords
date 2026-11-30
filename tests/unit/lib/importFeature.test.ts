import { afterEach, describe, expect, it } from "vitest";
import {
  getImportMaxPlannedMutations,
  IMPORT_MAX_PLANNED_MUTATIONS_ENV,
  ImportMutationLimitConfigurationError,
} from "@/lib/importFeature";

const originalMutationLimit = process.env[IMPORT_MAX_PLANNED_MUTATIONS_ENV];

afterEach(() => {
  if (originalMutationLimit === undefined) {
    delete process.env[IMPORT_MAX_PLANNED_MUTATIONS_ENV];
  } else {
    process.env[IMPORT_MAX_PLANNED_MUTATIONS_ENV] = originalMutationLimit;
  }
});

describe("Import plan mutation limit", () => {
  it("accepts only a positive, benchmark-configured mutation cap", () => {
    for (const value of [undefined, "", "0", "-1", "1.5", "many"]) {
      if (value === undefined) delete process.env[IMPORT_MAX_PLANNED_MUTATIONS_ENV];
      else process.env[IMPORT_MAX_PLANNED_MUTATIONS_ENV] = value;

      expect(() => getImportMaxPlannedMutations()).toThrow(
        ImportMutationLimitConfigurationError
      );
    }

    process.env[IMPORT_MAX_PLANNED_MUTATIONS_ENV] = " 50000 ";
    expect(getImportMaxPlannedMutations()).toBe(50000);
  });
});
