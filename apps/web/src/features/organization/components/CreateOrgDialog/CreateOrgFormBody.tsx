"use client";

import { Button } from "@hvelv/ui/components/button";
import { DialogFooter, DialogSection } from "@hvelv/ui/components/dialog";
import { Form } from "@hvelv/ui/components/form";

import { useCreateOrg } from "@/features/organization/hooks/org/switcher/useCreateOrg";

import { IndustryTypeField } from "./IndustryTypeField";
import { StorageRegionField } from "./StorageRegionField";
import { useCreateOrgForm } from "./useCreateOrgForm";
import { WorkspaceNameField } from "./WorkspaceNameField";
import { WorkspaceUrlField } from "./WorkspaceUrlField";

export function CreateOrgFormBody({
  create,
  onClose,
}: {
  create: ReturnType<typeof useCreateOrg>["create"];
  onClose: () => void;
}) {
  const orgForm = useCreateOrgForm({ create, onClose });

  return (
    <Form {...orgForm.form}>
      <form
        onSubmit={orgForm.form.handleSubmit(orgForm.onSubmit)}
        className="space-y-4"
      >
        <DialogSection className="space-y-6">
          <WorkspaceNameField orgForm={orgForm} />
          <WorkspaceUrlField orgForm={orgForm} />
          <IndustryTypeField orgForm={orgForm} />
          <StorageRegionField orgForm={orgForm} />
        </DialogSection>

        <DialogFooter>
          <div className="flex w-full justify-end space-x-3">
            <Button
              type="button"
              variant="outline"
              size="default"
              onClick={orgForm.handleCancel}
              text={orgForm.formMessages.cancel}
            />
            <Button
              type="submit"
              size="default"
              disabled={
                orgForm.form.formState.isSubmitting || !orgForm.isSlugAvailable
              }
              loading={orgForm.form.formState.isSubmitting}
              text={orgForm.formMessages.createOrganization}
            />
          </div>
        </DialogFooter>
      </form>
    </Form>
  );
}
