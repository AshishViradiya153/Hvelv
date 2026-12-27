import "server-only";

import { db } from "@hvelv/db";
import { CustomFieldResponse } from "@hvelv/db/schema";

import { ApiError } from "@/lib/api/errors";

export type CustomFieldAnswer = {
  identifier: string;
  label: string;
  response: string;
};

type ConfiguredField = {
  identifier: string;
  label: string;
  required: boolean;
  type: string;
  options: readonly string[] | null;
};

function validateCustomFieldAnswers(
  fields: readonly ConfiguredField[],
  answers: readonly CustomFieldAnswer[],
): void {
  if (fields.length === 0) {
    throw new ApiError({
      code: "unprocessable_entity",
      message: "This link has no custom fields configured",
    });
  }

  const byIdentifier = new Map(
    fields.map((field) => [field.identifier, field]),
  );
  const optionsByIdentifier = new Map(
    fields.map((field) => [field.identifier, new Set(field.options ?? [])]),
  );

  const identifiers = new Set(answers.map((answer) => answer.identifier));
  if (identifiers.size !== answers.length) {
    throw new ApiError({
      code: "unprocessable_entity",
      message: "Duplicate field identifiers in responses",
    });
  }
  if (identifiers.size !== fields.length) {
    throw new ApiError({
      code: "unprocessable_entity",
      message: "Number of responses does not match number of custom fields",
    });
  }

  for (const answer of answers) {
    const field = byIdentifier.get(answer.identifier);
    if (!field) {
      throw new ApiError({
        code: "unprocessable_entity",
        message: `Field ${answer.identifier} is not part of this link's custom fields`,
      });
    }

    const trimmed = answer.response.trim();
    if (field.required && !trimmed) {
      throw new ApiError({
        code: "unprocessable_entity",
        message: `Required field ${field.label} cannot be empty`,
      });
    }
    if (!trimmed) continue;

    const options =
      optionsByIdentifier.get(answer.identifier) ?? new Set<string>();
    if (field.type === "NUMBER") {
      if (!/^-?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(trimmed)) {
        throw new ApiError({
          code: "unprocessable_entity",
          message: `Invalid number for field ${field.label}`,
        });
      }
    } else if (field.type === "PHONE_NUMBER") {
      const digits = trimmed.replace(/\D/g, "");
      if (
        !/^\+?[0-9\s().-]{7,20}$/.test(trimmed) ||
        digits.length < 7 ||
        digits.length > 15
      ) {
        throw new ApiError({
          code: "unprocessable_entity",
          message: `Invalid phone number for field ${field.label}`,
        });
      }
    } else if (field.type === "URL") {
      let valid: boolean;
      try {
        const parsed = new URL(trimmed);
        valid = parsed.protocol === "http:" || parsed.protocol === "https:";
      } catch {
        valid = false;
      }
      if (!valid) {
        throw new ApiError({
          code: "unprocessable_entity",
          message: `Invalid URL for field ${field.label}`,
        });
      }
    } else if (field.type === "CHECKBOX") {
      if (!["true", "false", "on", "off"].includes(trimmed)) {
        throw new ApiError({
          code: "unprocessable_entity",
          message: `Invalid checkbox value for field ${field.label}`,
        });
      }
    }
    if (field.type === "SELECT") {
      if (options.size > 0 && !options.has(answer.response)) {
        throw new ApiError({
          code: "unprocessable_entity",
          message: `Invalid option selected for field ${field.label}`,
        });
      }
    } else if (field.type === "MULTI_SELECT" && options.size > 0) {
      for (const option of answer.response
        .split(",")
        .map((o) => o.trim())
        .filter(Boolean)) {
        if (!options.has(option)) {
          throw new ApiError({
            code: "unprocessable_entity",
            message: `Invalid option "${option}" selected for field ${field.label}`,
          });
        }
      }
    }
  }
}

export async function saveResponses(input: {
  linkId: string;
  viewId: string;
  organizationId: string;
  answers: CustomFieldAnswer[];
}): Promise<void> {
  const { linkId, viewId, organizationId, answers } = input;
  const viewRow = await db.query.View.findFirst({
    columns: { id: true, linkId: true, organizationId: true },
    where: { id: viewId, linkId },
    with: {
      Link: {
        columns: { id: true },
        with: {
          CustomFields: {
            columns: {
              id: true,
              identifier: true,
              label: true,
              required: true,
              type: true,
              options: true,
            },
            where: { disabled: false },
            orderBy: { orderIndex: "asc" },
          },
        },
      },
    },
  });

  if (!viewRow) {
    throw new ApiError({
      code: "not_found",
      message: "View not found or does not belong to this link",
    });
  }
  if (viewRow.organizationId !== organizationId) {
    throw new ApiError({
      code: "bad_request",
      message: "Organization not found for this view",
    });
  }

  const fields = viewRow.Link?.CustomFields ?? [];
  validateCustomFieldAnswers(fields, answers);

  const byIdentifier = new Map(
    fields.map((field) => [field.identifier, field]),
  );
  const data = answers.map((answer) => ({
    identifier: answer.identifier,
    label: byIdentifier.get(answer.identifier)?.label ?? answer.identifier,
    response: answer.response,
  }));
  // Re-submission replaces the stored answers instead of being silently
  // discarded while the route reports success.
  await db
    .insert(CustomFieldResponse)
    .values({ viewId, data })
    .onConflictDoUpdate({
      target: CustomFieldResponse.viewId,
      set: { data },
    });
}
