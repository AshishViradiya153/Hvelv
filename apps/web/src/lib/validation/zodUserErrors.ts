import { z, type ZodError } from "zod";

const FIELD_LABELS: Record<string, string> = {
  name: "Name",
  text: "Text",
  label: "Label",
  identifier: "Identifier",
  password: "Password",
  email: "Email",
  title: "Title",
  description: "Description",
  color: "Color",
  bucket: "Bucket",
  region: "Region",
  key: "Key",
  slug: "Slug",
  agreementId: "Agreement",
  watermarkText: "Watermark text",
  watermarkConfigId: "Watermark",
  organizationId: "Organization",
  documentId: "Document",
  dataRoomId: "Data room",
  folderId: "Folder",
  linkId: "Link",
  tagId: "Tag",
  groupId: "Group",
  viewerId: "Viewer",
};

let configured = false;

function pathLabel(path: readonly PropertyKey[]): string {
  const key = [...path]
    .reverse()
    .find((segment): segment is string => typeof segment === "string");
  if (!key) return "This field";
  if (FIELD_LABELS[key]) return FIELD_LABELS[key];
  return key
    .replace(/_/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/^./, (char) => char.toUpperCase());
}

/** Plain-English Zod 4 defaults (not Lingui), translated at display; import on client and server. */
function configureZodUserErrors(): void {
  if (configured) return;
  configured = true;

  z.config({
    customError: (iss) => {
      const label = pathLabel(iss.path ?? []);

      if (iss.code === "too_small") {
        if (iss.origin === "string") {
          if (iss.minimum === 1) return `${label} is required`;
          return `${label} must be at least ${iss.minimum} characters`;
        }
        if (iss.origin === "array") {
          if (iss.minimum === 1) {
            return `Select at least one ${label.toLowerCase()}`;
          }
          return `Select at least ${iss.minimum} items`;
        }
        if (iss.origin === "number") {
          return `${label} must be at least ${iss.minimum}`;
        }
      }

      if (iss.code === "too_big") {
        if (iss.origin === "string") {
          return `${label} must be at most ${iss.maximum} characters`;
        }
        if (iss.origin === "array") {
          return `Select at most ${iss.maximum} items`;
        }
        if (iss.origin === "number") {
          return `${label} must be at most ${iss.maximum}`;
        }
      }

      if (iss.code === "invalid_type") {
        if (
          (iss.expected === "string" || iss.expected === "number") &&
          (iss.input === undefined || iss.input === null)
        ) {
          return `${label} is required`;
        }
        return `Invalid value for ${label.toLowerCase()}`;
      }

      if (iss.code === "invalid_format") {
        if (iss.format === "email") return "Enter a valid email address";
        if (iss.format === "url") return "Enter a valid URL";
        if (iss.format === "uuid") return "Invalid ID";
        return `Invalid ${label.toLowerCase()} format`;
      }

      if (iss.code === "invalid_value") {
        return `Invalid value for ${label.toLowerCase()}`;
      }

      return undefined;
    },
  });
}

configureZodUserErrors();

/** Never use `ZodError.message` in Zod 4 - it is a JSON dump of all issues, not this. */
export function firstZodMessage(
  error: ZodError,
  fallback = "Invalid input",
): string {
  return error.issues[0]?.message ?? fallback;
}
