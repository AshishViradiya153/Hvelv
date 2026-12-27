import * as z from "zod";

import { validatePurpose } from "@/features/datarooms/shared/rooms/validatePurpose";

export type DataroomFormMsgs = {
  nameRequired: string;
  nameTooLong: string;
  purposeRequired: string;
  purposeTypeRequired: string;
  customPurposeRequired: string;
  customPurposeMax: string;
};

export function dataroomFormSchema(messages: DataroomFormMsgs) {
  return z
    .object({
      name: z
        .string()
        .min(1, messages.nameRequired)
        .max(255, messages.nameTooLong)
        .trim(),
      purpose: z.string().min(1, messages.purposeRequired),
      purposeType: z.string().min(1, messages.purposeTypeRequired),
      customPurpose: z.string().optional(),
    })
    .superRefine((data, ctx) => {
      const purposeError = validatePurpose(
        data.purpose,
        data.purposeType,
        data.customPurpose,
      );
      if (purposeError) {
        const purposeErrorMessage = purposeError.message ?? "";
        const loweredPurposeError = purposeErrorMessage.toLowerCase();
        const isPurposeError =
          loweredPurposeError.includes("purpose") &&
          !loweredPurposeError.includes("custom");
        const isCustomError = loweredPurposeError.includes("custom");
        const path: (keyof typeof data)[] = isCustomError
          ? ["customPurpose"]
          : isPurposeError && !data.purpose
            ? ["purpose"]
            : ["purposeType"];
        ctx.addIssue({
          code: "custom",
          message: isCustomError
            ? purposeErrorMessage.includes("255")
              ? messages.customPurposeMax
              : messages.customPurposeRequired
            : purposeErrorMessage.includes("purposeType")
              ? messages.purposeTypeRequired
              : messages.purposeRequired,
          path,
        });
      }
    });
}

export type DataroomValues = z.infer<ReturnType<typeof dataroomFormSchema>>;
