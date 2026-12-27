import "server-only";

import { z } from "zod";

import type { Method } from "./schemas";

export interface JsonObject {
  type?: unknown;
  properties?: Record<string, unknown> | undefined;
  required?: string[] | undefined;
  description?: string | undefined;
}

export function schemaJson(
  schema: z.core.$ZodType,
  io: "input" | "output" = "input",
): JsonObject {
  const json = z.toJSONSchema(schema, { io }) as JsonObject;
  return json;
}

export function objectSchemaJson(schema: z.core.$ZodType): JsonObject {
  const json = schemaJson(schema);
  if (json.type !== "object" || !json.properties) {
    throw new Error("openapi: query/params/body schema must be an object");
  }
  return json;
}

/** Bodies may be a union of objects (discriminated unions render as oneOf);
 *  query and path params must stay a single object. */
export function bodySchemaJson(schema: z.core.$ZodType): JsonObject {
  const json = schemaJson(schema) as JsonObject & {
    oneOf?: unknown[] | undefined;
    anyOf?: unknown[] | undefined;
  };
  const union = json.oneOf ?? json.anyOf;
  if ((json.type !== "object" || !json.properties) && !Array.isArray(union)) {
    throw new Error(
      "openapi: request body schema must be an object or a union of objects",
    );
  }
  return json;
}

export function toQueryParameters(
  schema: z.core.$ZodType,
): Array<Record<string, unknown>> {
  const json = objectSchemaJson(schema);
  return Object.entries(json.properties ?? {}).map(([name, property]) => ({
    name,
    in: "query",
    required: json.required?.includes(name) ?? false,
    schema: property,
  }));
}

export function toHeaderParameters(
  schema: z.core.$ZodType,
): Array<Record<string, unknown>> {
  const json = objectSchemaJson(schema);
  return Object.entries(json.properties ?? {}).map(([name, property]) => ({
    name,
    in: "header",
    required: json.required?.includes(name) ?? false,
    schema: property,
  }));
}

/** Path parameters come from the path template; declared schemas refine them. */
export function pathParameters(
  path: string,
  schema?: z.core.$ZodType | undefined,
): Array<Record<string, unknown>> {
  const declared = schema ? (objectSchemaJson(schema).properties ?? {}) : {};
  return [...path.matchAll(/\{([^}]+)\}/g)].flatMap((match) => {
    const name = match[1];
    if (!name) return [];
    return [
      {
        name,
        in: "path",
        required: true,
        schema: declared[name] ?? { type: "string" },
      },
    ];
  });
}

export function registryKey(method: Method, path: string): string {
  return `${method.toUpperCase()} /v1${path.replace(/\{([^}]+)\}/g, ":$1")}`;
}
