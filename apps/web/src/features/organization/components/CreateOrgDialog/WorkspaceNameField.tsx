"use client";

import { Input } from "@hvelv/ui/components/input";
import { Label } from "@hvelv/ui/components/label";

import { ErrorMessage, FormField } from "@/lib/schemas/organizationFormFields";

import type { CreateOrgForm } from "./useCreateOrgForm";

export function WorkspaceNameField({ orgForm }: { orgForm: CreateOrgForm }) {
  return (
    <FormField>
      <Label htmlFor="workspace-name">
        {orgForm.formMessages.organizationNameLabel}
      </Label>
      <Input
        id="workspace-name"
        // eslint-disable-next-line react-hooks/refs -- react-hook-form messages object is stable (form hook return)
        placeholder={orgForm.formMessages.organizationNamePlaceholder}
        // eslint-disable-next-line react-hooks/refs -- react-hook-form field ref binds during render by design
        ref={orgForm.nameField.ref}
        // eslint-disable-next-line react-hooks/refs -- react-hook-form field props bind during render by design
        name={orgForm.nameField.name}
        // eslint-disable-next-line react-hooks/refs -- react-hook-form field props bind during render by design
        onBlur={orgForm.nameField.onBlur}
        onChange={(e) => {
          void orgForm.nameField.onChange(e);
          orgForm.syncSlugFromWorkspaceName(e.target.value);
        }}
      />
      <ErrorMessage
        // eslint-disable-next-line react-hooks/refs -- react-hook-form formState read; form object is stable
        error={orgForm.form.formState.errors.workspaceName?.message}
      />
    </FormField>
  );
}
