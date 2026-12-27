import { createRandomStringGenerator } from "@better-auth/utils/random";
import { nanoid } from "nanoid";

export { isEmailMatched } from "@hvelv/shared/lib/domain";

const generateNumericCode = createRandomStringGenerator("0-9");

export function generateOTP(): string {
  return generateNumericCode(6);
}

/** Format: `prefix_<32 chars>`. */
export function newId(prefix: string): string {
  const id = nanoid(32);
  return `${prefix}_${id}`;
}

/** Auth endpoint path suffix matcher shared by server plugins. */
export function pathEndsWith(
  path: string | undefined,
  suffix: string,
): boolean {
  return Boolean(path && (path === suffix || path.endsWith(suffix)));
}
