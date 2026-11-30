import { ImportExperienceRetiredError, ImportValidationError } from "./import-errors";

export const GUIDED_SETUP_V2 = "GUIDED_SETUP_V2" as const;

export function isSetupImport(sourceConfiguration: unknown, engineVersion = 2): boolean {
    return engineVersion === 2 && !!sourceConfiguration && typeof sourceConfiguration === "object"
        && "experience" in sourceConfiguration && sourceConfiguration.experience === GUIDED_SETUP_V2;
}

export function assertCurrentImportExperience(sourceConfiguration: unknown, engineVersion = 2): void {
    if (!isSetupImport(sourceConfiguration, engineVersion)) throw new ImportExperienceRetiredError();
}

export function parseCreateImportExperience(value: unknown): typeof GUIDED_SETUP_V2 {
    if (value !== undefined && value !== GUIDED_SETUP_V2) {
        throw new ImportValidationError("This import format is no longer supported. Start a new import using the current setup.");
    }
    return GUIDED_SETUP_V2;
}
