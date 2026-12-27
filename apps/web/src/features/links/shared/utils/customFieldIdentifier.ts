/** The other fields' identifiers, so a new one never collides with them. */
export function otherIdentifiers(
  fields: readonly { identifier?: string | undefined }[] | undefined,
  index: number,
): string[] {
  return (fields ?? []).flatMap((field, i) =>
    i !== index && field.identifier ? [field.identifier] : [],
  );
}

/** Schema max is 64; leave room for a `_N` de-dup suffix. */
const MAX_BASE_LENGTH = 56;

/** A snake_case identifier from the label, unique (case-insensitive) among `existingIdentifiers`. */
export function generateIdentifier(
  label: string,
  index: number,
  existingIdentifiers?: string[],
): string {
  if (!label) return `field_${index}`;

  let baseIdentifier = label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, MAX_BASE_LENGTH)
    .replace(/_+$/, "");

  if (!baseIdentifier) {
    baseIdentifier = `field_${index}`;
  }

  if (existingIdentifiers) {
    let identifier = baseIdentifier;
    let counter = 1;
    const lowerExisting = new Set(
      existingIdentifiers.map((id) => id.toLowerCase()),
    );
    while (lowerExisting.has(identifier.toLowerCase())) {
      identifier = `${baseIdentifier}_${counter}`;
      counter++;
    }
    return identifier;
  }

  return baseIdentifier;
}
