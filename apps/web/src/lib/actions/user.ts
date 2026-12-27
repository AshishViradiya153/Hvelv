"use server";

import { revalidatePath } from "next/cache";
import { tasks } from "@trigger.dev/sdk/v3";
import { waitUntil } from "@vercel/functions";
import { z } from "zod";

import { db, eq } from "@hvelv/db";
import { User } from "@hvelv/db/schema";

import {
  isFreshSession,
  withActionAuth,
  type ActionContext,
  type ActionOutcome,
} from "@/features/auth/server/flows/actionMiddleware";
import { checkAccount } from "@/lib/deletion/checkAccount";
import { sendAccountGoodbye } from "@/lib/emails/sendAccountGoodbye";
import { isHostedImageUrl } from "@/lib/storage/hostedImageUrl";
import { deleteImage, uploadImage } from "@/lib/storage/imageStore";
import type { deleteUser as userDelete } from "@/lib/trigger/deleteUser.task";

const updateUserSchema = z.object({
  name: z.string().trim().min(1).max(255).optional(),
  email: z.email().optional(),
  image: z.string().max(2_097_152).optional(),
  lastActiveOrganizationId: z.string().optional().nullable(),
});

interface UserUpdateOptions {
  name?: string | undefined;
  email?: string | undefined;
  image?: string | undefined;
  lastActiveOrganizationId?: string | null | undefined;
}

export async function updateUser(
  params: UserUpdateOptions,
): Promise<ActionOutcome<void>> {
  return withActionAuth<UserUpdateOptions, void>(
    async (context: ActionContext) => {
      const { user } = context;

      const validated = updateUserSchema.parse(params);

      if (validated.email && validated.email !== user.email) {
        return {
          success: false,
          error:
            "Email changes must be done through the email change verification flow. Please use the changeEmail method from the client.",
        };
      }

      if (validated.lastActiveOrganizationId !== undefined) {
        if (validated.lastActiveOrganizationId) {
          const member = await db.query.Member.findFirst({
            where: {
              userId: user.id,
              organizationId: validated.lastActiveOrganizationId,
            },
          });

          if (!member) {
            return {
              success: false,
              error: "You don't have access to this organization.",
            };
          }
        }
      }

      let uploadedImage: string | undefined = undefined;
      let imageUploadError: string | null = null;
      // Replaced/cleared hosted image: deleted only after the row update
      // lands, so a failed update never leaves User.image dangling.
      let staleHostedImage: string | null = null;

      if (validated.image !== undefined) {
        const currentUser = await db.query.User.findFirst({
          columns: { image: true },
          where: { id: user.id },
        });

        const currentImage = currentUser?.image;

        if (validated.image) {
          if (validated.image.startsWith("data:image/")) {
            // Data URLs upload server-side; profile images normally arrive already uploaded.
            try {
              uploadedImage = await uploadImage({
                imageSource: validated.image,
                organizationId: user.id,
                imageType: "profile",
                imageSubtype: "avatar",
                identifier: user.id,
              });
            } catch (error) {
              console.error("Failed to upload user image:", error);
              imageUploadError = "Image upload failed. Please try again.";
              uploadedImage = currentImage || undefined;
            }
          } else if (
            isHostedImageUrl(validated.image) ||
            /^https:\/\//i.test(validated.image)
          ) {
            uploadedImage = validated.image;
          } else {
            imageUploadError =
              "Image must be an https URL or an uploaded image.";
            uploadedImage = currentImage || undefined;
          }

          if (
            currentImage &&
            isHostedImageUrl(currentImage) &&
            currentImage !== uploadedImage
          ) {
            staleHostedImage = currentImage;
          }
        } else {
          if (currentImage && isHostedImageUrl(currentImage)) {
            staleHostedImage = currentImage;
          }
          uploadedImage = undefined;
        }
      }

      const updateFields: {
        name?: string | undefined;
        image?: string | null | undefined;
        lastActiveOrganizationId?: string | null | undefined;
      } = {};

      if (validated.name !== undefined) {
        updateFields.name = validated.name;
      }

      if (validated.image !== undefined) {
        updateFields.image = uploadedImage || null;
      }

      if (validated.lastActiveOrganizationId !== undefined) {
        updateFields.lastActiveOrganizationId =
          validated.lastActiveOrganizationId;
      }

      await db
        .update(User)
        .set({ ...updateFields, updatedAt: new Date() })
        .where(eq(User.id, user.id));

      if (staleHostedImage) {
        try {
          await deleteImage(staleHostedImage, {
            expectedOrganizationId: user.id,
          });
        } catch (error) {
          console.error("Failed to delete replaced user image:", error);
        }
      }

      if (imageUploadError) {
        return {
          success: true,
          data: undefined,
          warning: imageUploadError,
        };
      }

      return {
        success: true,
        data: undefined,
      };
    },
  )(params);
}

type UserDeleteOptions = Record<string, unknown>;

export async function deleteUser(
  params: UserDeleteOptions,
): Promise<ActionOutcome> {
  return withActionAuth<UserDeleteOptions, void>(
    async (context: ActionContext, _validated: UserDeleteOptions) => {
      const { user } = context;
      // Step-up: account deletion requires a fresh session (15 min),
      // mirroring better-auth freshAge for sensitive operations.
      if (!isFreshSession(context.session.createdAt)) {
        return {
          success: false,
          error: "Please sign in again to delete your account.",
          code: "reauth_required",
        };
      }

      const check = await checkAccount(user.id);
      if (!check.canDelete) {
        return {
          success: false,
          error: check.gates[0]?.message ?? "Account cannot be deleted yet.",
        };
      }

      // Trigger BEFORE the goodbye mail: if queueing fails, the action
      // errors honestly and the user is not told they are deleted
      // while the account lives (mirrors the org-delete ordering).
      await tasks.trigger<typeof userDelete>("delete-user", {
        userId: user.id,
        requestedByUserId: user.id,
      });

      const to = user.email.trim();
      if (to) {
        waitUntil(
          sendAccountGoodbye({
            to,
            name: user.name,
          }).catch((err: unknown) => {
            console.error(
              "Account goodbye email failed (delete already queued):",
              err,
            );
          }),
        );
      }

      revalidatePath("/", "layout");

      return { success: true, data: undefined };
    },
  )(params);
}
