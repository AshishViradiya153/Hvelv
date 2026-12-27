"use client";

import { Plural, Trans } from "@lingui/react/macro";

import { getItemsCount, type ItemsCount } from "./itemsCount";

export type ItemsActionVariant =
  | { kind: "restore"; scope: "org" | "dataroom" }
  | { kind: "permanent-delete"; scope: "org" | "dataroom" }
  | {
      kind: "move-to-trash";
      scope: "org" | "dataroom" | "permanent-free";
    };

function NestedItemsNote({
  totalItemsInFolders,
  variant,
}: {
  totalItemsInFolders: number;
  variant: ItemsActionVariant;
}) {
  if (totalItemsInFolders <= 0) {
    return null;
  }

  if (variant.kind === "restore") {
    if (variant.scope === "dataroom") {
      return (
        <>
          {" "}
          <Trans>
            The selected folders contain{" "}
            <Plural value={totalItemsInFolders} one="# item" other="# items" />{" "}
            that will also be restored in this dataroom.
          </Trans>
        </>
      );
    }

    return (
      <>
        {" "}
        <Trans>
          The selected folders contain{" "}
          <Plural value={totalItemsInFolders} one="# item" other="# items" />{" "}
          that will also be restored.
        </Trans>
      </>
    );
  }

  if (variant.kind === "permanent-delete") {
    if (variant.scope === "dataroom") {
      return (
        <>
          {" "}
          <Trans>
            The selected folders contain{" "}
            <Plural value={totalItemsInFolders} one="# item" other="# items" />{" "}
            that will also be permanently deleted from this dataroom.
          </Trans>
        </>
      );
    }

    return (
      <>
        {" "}
        <Trans>
          The selected folders contain{" "}
          <Plural value={totalItemsInFolders} one="# item" other="# items" />{" "}
          that will also be permanently deleted.
        </Trans>
      </>
    );
  }

  if (variant.scope === "permanent-free") {
    return (
      <>
        {" "}
        <Trans>
          The selected folders contain{" "}
          <Plural value={totalItemsInFolders} one="# item" other="# items" />{" "}
          that will also be moved permanently.
        </Trans>
      </>
    );
  }

  if (variant.scope === "dataroom") {
    return (
      <>
        {" "}
        <Trans>
          The selected folders contain{" "}
          <Plural value={totalItemsInFolders} one="# item" other="# items" />{" "}
          that will also be moved to this dataroom&apos;s trash.
        </Trans>
      </>
    );
  }

  return (
    <>
      {" "}
      <Trans>
        The selected folders contain{" "}
        <Plural value={totalItemsInFolders} one="# item" other="# items" /> that
        will also be moved to the trash.
      </Trans>
    </>
  );
}

function ActionSuffix({ variant }: { variant: ItemsActionVariant }) {
  if (variant.kind === "permanent-delete") {
    if (variant.scope === "dataroom") {
      return (
        <>
          {" "}
          <Trans>
            They will disappear from this dataroom and cannot be recovered here.
            Underlying files stay in All documents unless you delete them there.
          </Trans>
        </>
      );
    }

    return (
      <>
        {" "}
        <Trans>This action cannot be undone.</Trans>
      </>
    );
  }

  return null;
}

function RestoreItemsDescription({
  totalFolders,
  totalDocuments,
  totalItemsInFolders,
  variant,
  inDataroom,
}: {
  totalFolders: number;
  totalDocuments: number;
  totalItemsInFolders: number;
  variant: Extract<ItemsActionVariant, { kind: "restore" }>;
  inDataroom: boolean;
}) {
  const nestedNote = (
    <NestedItemsNote
      totalItemsInFolders={totalItemsInFolders}
      variant={variant}
    />
  );

  if (totalFolders > 0 && totalDocuments > 0) {
    if (inDataroom) {
      return (
        <>
          <Trans>
            Are you sure you want to restore{" "}
            <Plural value={totalFolders} one="# folder" other="# folders" /> and{" "}
            <Plural
              value={totalDocuments}
              one="# document"
              other="# documents"
            />{" "}
            in this dataroom?
          </Trans>
          {nestedNote}
        </>
      );
    }

    return (
      <>
        <Trans>
          Are you sure you want to restore{" "}
          <Plural value={totalFolders} one="# folder" other="# folders" /> and{" "}
          <Plural value={totalDocuments} one="# document" other="# documents" />
          ?
        </Trans>
        {nestedNote}
      </>
    );
  }

  if (totalFolders > 0) {
    if (inDataroom) {
      return (
        <>
          <Trans>
            Are you sure you want to restore{" "}
            <Plural value={totalFolders} one="# folder" other="# folders" /> in
            this dataroom?
          </Trans>
          {nestedNote}
        </>
      );
    }

    return (
      <>
        <Trans>
          Are you sure you want to restore{" "}
          <Plural value={totalFolders} one="# folder" other="# folders" />?
        </Trans>
        {nestedNote}
      </>
    );
  }

  if (totalDocuments > 0) {
    if (inDataroom) {
      return (
        <Trans>
          Are you sure you want to restore{" "}
          <Plural value={totalDocuments} one="# document" other="# documents" />{" "}
          in this dataroom?
        </Trans>
      );
    }

    return (
      <Trans>
        Are you sure you want to restore{" "}
        <Plural value={totalDocuments} one="# document" other="# documents" />?
      </Trans>
    );
  }

  if (inDataroom) {
    return (
      <Trans>
        Are you sure you want to restore these items in this dataroom?
      </Trans>
    );
  }

  return <Trans>Are you sure you want to restore these items?</Trans>;
}

function DeleteItemsDescription({
  totalFolders,
  totalDocuments,
  totalSections,
  totalExports,
  totalItemsInFolders,
  variant,
  inDataroom,
}: {
  totalFolders: number;
  totalDocuments: number;
  totalSections: number;
  totalExports: number;
  totalItemsInFolders: number;
  variant: Extract<ItemsActionVariant, { kind: "permanent-delete" }>;
  inDataroom: boolean;
}) {
  const nestedNote = (
    <NestedItemsNote
      totalItemsInFolders={totalItemsInFolders}
      variant={variant}
    />
  );
  const actionSuffix = <ActionSuffix variant={variant} />;

  // Export archives only (downloads center) - no folder/document semantics,
  // so no nested note or dataroom file suffix.
  if (
    totalExports > 0 &&
    totalFolders === 0 &&
    totalDocuments === 0 &&
    totalSections === 0
  ) {
    return (
      <>
        <Trans>
          Are you sure you want to permanently delete{" "}
          <Plural value={totalExports} one="# export" other="# exports" />?
        </Trans>{" "}
        <Trans>This action cannot be undone.</Trans>
      </>
    );
  }

  // Section headers only (singular/plural) - not folders.
  if (totalSections > 0 && totalFolders === 0 && totalDocuments === 0) {
    return <Trans>Are you sure you want to permanently delete?</Trans>;
  }

  // Mixed selection that includes sections - keep copy generic ("items").
  if (totalSections > 0) {
    if (inDataroom) {
      return (
        <>
          <Trans>
            Are you sure you want to permanently delete these items from this
            dataroom?
          </Trans>
          {nestedNote}
          {actionSuffix}
        </>
      );
    }
    return (
      <>
        <Trans>Are you sure you want to permanently delete these items?</Trans>
        {nestedNote}
        {actionSuffix}
      </>
    );
  }

  if (totalFolders > 0 && totalDocuments > 0) {
    if (inDataroom) {
      return (
        <>
          <Trans>
            Are you sure you want to permanently delete{" "}
            <Plural value={totalFolders} one="# folder" other="# folders" /> and{" "}
            <Plural
              value={totalDocuments}
              one="# document"
              other="# documents"
            />{" "}
            from this dataroom?
          </Trans>
          {nestedNote}
          {actionSuffix}
        </>
      );
    }

    return (
      <>
        <Trans>
          Are you sure you want to permanently delete{" "}
          <Plural value={totalFolders} one="# folder" other="# folders" /> and{" "}
          <Plural value={totalDocuments} one="# document" other="# documents" />
          ?
        </Trans>
        {nestedNote}
        {actionSuffix}
      </>
    );
  }

  if (totalFolders > 0) {
    if (inDataroom) {
      return (
        <>
          <Trans>
            Are you sure you want to permanently delete{" "}
            <Plural value={totalFolders} one="# folder" other="# folders" />{" "}
            from this dataroom?
          </Trans>
          {nestedNote}
          {actionSuffix}
        </>
      );
    }

    return (
      <>
        <Trans>
          Are you sure you want to permanently delete{" "}
          <Plural value={totalFolders} one="# folder" other="# folders" />?
        </Trans>
        {nestedNote}
        {actionSuffix}
      </>
    );
  }

  if (totalDocuments > 0) {
    if (inDataroom) {
      return (
        <>
          <Trans>
            Are you sure you want to permanently delete{" "}
            <Plural
              value={totalDocuments}
              one="# document"
              other="# documents"
            />{" "}
            from this dataroom?
          </Trans>
          {actionSuffix}
        </>
      );
    }

    return (
      <>
        <Trans>
          Are you sure you want to permanently delete{" "}
          <Plural value={totalDocuments} one="# document" other="# documents" />
          ?
        </Trans>
        {actionSuffix}
      </>
    );
  }

  if (inDataroom) {
    return (
      <>
        <Trans>
          Are you sure you want to permanently delete these items from this
          dataroom?
        </Trans>
        {actionSuffix}
      </>
    );
  }

  return (
    <>
      <Trans>Are you sure you want to permanently delete these items?</Trans>
      {actionSuffix}
    </>
  );
}

function MoveToTrashItemsDescription({
  totalFolders,
  totalDocuments,
  totalItemsInFolders,
  variant,
}: {
  totalFolders: number;
  totalDocuments: number;
  totalItemsInFolders: number;
  variant: Extract<ItemsActionVariant, { kind: "move-to-trash" }>;
}) {
  const nestedNote = (
    <NestedItemsNote
      totalItemsInFolders={totalItemsInFolders}
      variant={variant}
    />
  );
  const moveScope = variant.scope;

  if (moveScope === "permanent-free") {
    if (totalFolders > 0 && totalDocuments > 0) {
      return (
        <>
          <Trans>
            Are you sure you want to permanently delete{" "}
            <Plural value={totalFolders} one="# folder" other="# folders" /> and{" "}
            <Plural
              value={totalDocuments}
              one="# document"
              other="# documents"
            />
            ?
          </Trans>
          {nestedNote}
        </>
      );
    }

    if (totalFolders > 0) {
      return (
        <>
          <Trans>
            Are you sure you want to permanently delete{" "}
            <Plural value={totalFolders} one="# folder" other="# folders" />?
          </Trans>
          {nestedNote}
        </>
      );
    }

    if (totalDocuments > 0) {
      return (
        <Trans>
          Are you sure you want to permanently delete{" "}
          <Plural value={totalDocuments} one="# document" other="# documents" />
          ?
        </Trans>
      );
    }

    return (
      <Trans>Are you sure you want to permanently delete these items?</Trans>
    );
  }

  if (moveScope === "dataroom") {
    if (totalFolders > 0 && totalDocuments > 0) {
      return (
        <>
          <Trans>
            Are you sure you want to move{" "}
            <Plural value={totalFolders} one="# folder" other="# folders" /> and{" "}
            <Plural
              value={totalDocuments}
              one="# document"
              other="# documents"
            />{" "}
            to this dataroom&apos;s trash?
          </Trans>
          {nestedNote}
        </>
      );
    }

    if (totalFolders > 0) {
      return (
        <>
          <Trans>
            Are you sure you want to move{" "}
            <Plural value={totalFolders} one="# folder" other="# folders" /> to
            this dataroom&apos;s trash?
          </Trans>
          {nestedNote}
        </>
      );
    }

    if (totalDocuments > 0) {
      return (
        <Trans>
          Are you sure you want to move{" "}
          <Plural value={totalDocuments} one="# document" other="# documents" />{" "}
          to this dataroom&apos;s trash?
        </Trans>
      );
    }

    return (
      <Trans>
        Are you sure you want to move these items to this dataroom&apos;s trash?
      </Trans>
    );
  }

  if (totalFolders > 0 && totalDocuments > 0) {
    return (
      <>
        <Trans>
          Are you sure you want to move{" "}
          <Plural value={totalFolders} one="# folder" other="# folders" /> and{" "}
          <Plural value={totalDocuments} one="# document" other="# documents" />{" "}
          to the trash?
        </Trans>
        {nestedNote}
      </>
    );
  }

  if (totalFolders > 0) {
    return (
      <>
        <Trans>
          Are you sure you want to move{" "}
          <Plural value={totalFolders} one="# folder" other="# folders" /> to
          the trash?
        </Trans>
        {nestedNote}
      </>
    );
  }

  if (totalDocuments > 0) {
    return (
      <Trans>
        Are you sure you want to move{" "}
        <Plural value={totalDocuments} one="# document" other="# documents" />{" "}
        to the trash?
      </Trans>
    );
  }

  return <Trans>Are you sure you want to move these items to the trash?</Trans>;
}

export function ItemsActionDescription({
  items,
  variant,
}: {
  items: ItemsCount;
  variant: ItemsActionVariant;
}) {
  const {
    totalFolders,
    totalDocuments,
    totalSections,
    totalExports,
    totalItemsInFolders,
  } = getItemsCount(items);

  if (variant.kind === "restore") {
    return (
      <RestoreItemsDescription
        totalFolders={totalFolders}
        totalDocuments={totalDocuments}
        totalItemsInFolders={totalItemsInFolders}
        variant={variant}
        inDataroom={variant.scope === "dataroom"}
      />
    );
  }

  if (variant.kind === "permanent-delete") {
    return (
      <DeleteItemsDescription
        totalFolders={totalFolders}
        totalDocuments={totalDocuments}
        totalSections={totalSections}
        totalExports={totalExports}
        totalItemsInFolders={totalItemsInFolders}
        variant={variant}
        inDataroom={variant.scope === "dataroom"}
      />
    );
  }

  return (
    <MoveToTrashItemsDescription
      totalFolders={totalFolders}
      totalDocuments={totalDocuments}
      totalItemsInFolders={totalItemsInFolders}
      variant={variant}
    />
  );
}
