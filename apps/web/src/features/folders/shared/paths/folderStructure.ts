import { msg, plural } from "@lingui/core/macro";
import { z } from "zod";

import type { MsgTr } from "@hvelv/shared/lib/i18n/msgTr";
import { MAX_TREE_DEPTH } from "@hvelv/shared/lib/treeDepth";

import { generateSlug } from "@/lib/utils/text/slug";

export type FolderNodeKind = "folder" | "section";

export interface FolderNode {
  name: string;
  /** Omitted means "folder"; sections are top-level dividers over their folder children. */
  kind?: FolderNodeKind | undefined;
  description?: string | undefined;
  children?: FolderNode[] | undefined;
}

/** Iterative shape check: bounded recursion, no stack overflow on hostile input. */
export function folderNodeSchema(translate: MsgTr) {
  return z.custom<FolderNode>(
    (value) => {
      const stack: Array<{ node: unknown; depth: number }> = [
        { node: value, depth: 0 },
      ];
      let totalNodes = 0;
      while (stack.length > 0) {
        const popped = stack.pop();
        if (!popped) break;
        const { node, depth } = popped;
        totalNodes += 1;
        if (depth > MAX_TREE_DEPTH || totalNodes > 1000) return false;
        if (typeof node !== "object" || node === null || Array.isArray(node)) {
          return false;
        }
        const entry = node as Record<string, unknown>;
        if (
          typeof entry["name"] !== "string" ||
          entry["name"]["length"] < 1 ||
          entry["name"]["length"] > 255
        ) {
          return false;
        }
        if (
          entry["kind"] !== undefined &&
          entry["kind"] !== "folder" &&
          entry["kind"] !== "section"
        ) {
          return false;
        }
        if (entry["kind"] === "section" && depth > 1) return false;
        if (
          entry["description"] !== undefined &&
          (typeof entry["description"] !== "string" ||
            entry["description"].length > 1000)
        ) {
          return false;
        }
        if (entry["children"] !== undefined) {
          if (
            !Array.isArray(entry["children"]) ||
            entry["children"].length > 500
          ) {
            return false;
          }
          for (const child of entry["children"])
            stack.push({ node: child, depth: depth + 1 });
        }
      }
      return true;
    },
    translate(msg`Invalid folder structure`),
  );
}

export const IMPORT_LIMITS = {
  maxDepth: MAX_TREE_DEPTH,
  maxCount: 500,
  maxPathLength: 400,
} as const;

export type FolderLimits = {
  maxDepth: number;
  maxCount: number;
  maxPathLength: number;
};

export interface StructureCheck {
  folderCount: number;
  sectionCount: number;
  maxDepth: number;
  errors: string[];
}

/** Bound error payloads: first few plus a count of the rest. */
function capStructureErrors(errors: string[], translate: MsgTr): string[] {
  if (errors.length <= 5) return errors;
  const remaining = errors.length - 5;
  return [
    ...errors.slice(0, 5),
    translate(
      msg`…and ${plural(remaining, { one: "# more error", other: "# more errors" })}`,
    ),
  ];
}

function validateFolderStructure(
  node: FolderNode,
  translate: MsgTr,
  depth: number = 0,
  path: string = "",
  counters: { folderCount: number; sectionCount: number } = {
    folderCount: 0,
    sectionCount: 0,
  },
  errors: string[] = [],
  maxDepthTracker: { depth: number } = { depth: 0 },
  limits: FolderLimits = IMPORT_LIMITS,
  realPath: string = "",
): StructureCheck {
  if (depth > maxDepthTracker.depth) {
    maxDepthTracker.depth = depth;
  }

  if (depth > limits.maxDepth) {
    const maxDepthLimit = limits.maxDepth;
    errors.push(
      translate(
        msg`Maximum folder depth of ${maxDepthLimit} exceeded at path: ${path}`,
      ),
    );
    return {
      folderCount: counters.folderCount,
      sectionCount: counters.sectionCount,
      maxDepth: maxDepthTracker.depth,
      errors,
    };
  }

  if (node.name !== "root") {
    const isSection = node.kind === "section";
    if (isSection && depth !== 1) {
      errors.push(translate(msg`Sections can only be added at the top level.`));
      return {
        folderCount: counters.folderCount,
        sectionCount: counters.sectionCount,
        maxDepth: maxDepthTracker.depth,
        errors,
      };
    }
    if (isSection) counters.sectionCount++;
    else counters.folderCount++;

    if (counters.folderCount + counters.sectionCount > limits.maxCount) {
      const maxCountLimit = limits.maxCount;
      errors.push(
        translate(msg`Maximum folder count of ${maxCountLimit} exceeded`),
      );
      return {
        folderCount: counters.folderCount,
        sectionCount: counters.sectionCount,
        maxDepth: maxDepthTracker.depth,
        errors,
      };
    }

    const trimmedName = node.name.trim();
    const displayPath = path || "root";
    if (!trimmedName || trimmedName === "." || trimmedName === "..") {
      errors.push(
        translate(msg`Folder name cannot be empty at path: ${displayPath}`),
      );
    } else if (trimmedName.length > 255) {
      errors.push(
        translate(
          msg`Folder name "${trimmedName}" exceeds maximum length of 255 characters at path: ${displayPath}`,
        ),
      );
    } else if (/[<>:"/\\|?*\p{Cc}]/u.test(trimmedName)) {
      errors.push(
        translate(
          msg`Folder name "${trimmedName}" contains invalid characters at path: ${displayPath}`,
        ),
      );
    }

    const slugifiedName = generateSlug(trimmedName);
    const currentPath = path ? `${path}/${slugifiedName}` : `/${slugifiedName}`;
    // Real length too: slugify can collapse non-Latin segments to "".
    const realCurrentPath = realPath
      ? `${realPath}/${trimmedName}`
      : `/${trimmedName}`;
    if (
      currentPath.length > limits.maxPathLength ||
      realCurrentPath.length > limits.maxPathLength
    ) {
      const maxPathLength = limits.maxPathLength;
      errors.push(
        translate(
          msg`Path length exceeds maximum of ${maxPathLength} characters: ${realCurrentPath}`,
        ),
      );
    }

    if (node.children && node.children.length > 0) {
      if (
        isSection &&
        node.children.some((child) => child.kind === "section")
      ) {
        errors.push(translate(msg`Sections cannot contain other sections.`));
      }
      const seenSiblings = new Set<string>();
      for (const child of node.children) {
        const siblingKey = child.name.trim().normalize("NFC").toLowerCase();
        if (siblingKey && seenSiblings.has(siblingKey)) {
          const duplicateName = child.name.trim();
          const duplicatePath = currentPath || "root";
          errors.push(
            translate(
              msg`Duplicate folder name "${duplicateName}" at path: ${duplicatePath}`,
            ),
          );
        } else if (siblingKey) {
          seenSiblings.add(siblingKey);
        }
        validateFolderStructure(
          child,
          translate,
          depth + 1,
          currentPath,
          counters,
          errors,
          maxDepthTracker,
          limits,
          realCurrentPath,
        );
      }
    }
  } else {
    // A non-wrapper "root" (including a leaf) is an error, never silent:
    // otherwise a real folder named "root" vanishes from counts and creates.
    if (depth > 0) {
      errors.push(
        translate(
          msg`"root" is only valid as the structure root at path: ${path}`,
        ),
      );
    }
    const seenSiblings = new Set<string>();
    for (const child of node.children ?? []) {
      const siblingKey = child.name.trim().normalize("NFC").toLowerCase();
      if (siblingKey && seenSiblings.has(siblingKey)) {
        const duplicateName = child.name.trim();
        errors.push(
          translate(
            msg`Duplicate folder name "${duplicateName}" at path: root`,
          ),
        );
      } else if (siblingKey) {
        seenSiblings.add(siblingKey);
      }
      validateFolderStructure(
        child,
        translate,
        depth + 1,
        "",
        counters,
        errors,
        maxDepthTracker,
        limits,
        realPath,
      );
    }
  }

  return {
    folderCount: counters.folderCount,
    sectionCount: counters.sectionCount,
    maxDepth: maxDepthTracker.depth,
    errors: capStructureErrors(errors, translate),
  };
}

export function wrapFoldersAsRoot(folders: FolderNode[]): FolderNode {
  return {
    name: "root",
    children: folders,
  };
}

/** Serialize a tree to relative paths, parents first, so imports share the drag-drop batched path. */
export function folderNodeTreeToPaths(
  node: FolderNode,
  base = "",
  out: string[] = [],
): string[] {
  if (node.name === "root") {
    for (const child of node.children ?? []) {
      folderNodeTreeToPaths(child, base, out);
    }
    return out;
  }

  const current = base ? `${base}/${node.name}` : node.name;
  out.push(current);
  for (const child of node.children ?? []) {
    folderNodeTreeToPaths(child, current, out);
  }
  return out;
}

export function validateFolderTree(
  node: FolderNode,
  translate: MsgTr,
  limits: FolderLimits = IMPORT_LIMITS,
): StructureCheck {
  return validateFolderStructure(
    node,
    translate,
    0,
    "",
    { folderCount: 0, sectionCount: 0 },
    [],
    { depth: 0 },
    limits,
    "",
  );
}

export function normalizeFolderStructure(structure: FolderNode): FolderNode {
  if (structure.name === "root") {
    return structure;
  }

  return wrapFoldersAsRoot([structure]);
}

export function folderStructureClipboard(
  structure: FolderNode,
  translate: MsgTr,
) {
  const outline = folderNodeToOutline(structure);
  const json = JSON.stringify(structure, null, 2);

  return [
    translate(msg`Folder structure (outline)`),
    outline || translate(msg`(empty)`),
    "",
    translate(msg`Folder structure (JSON)`),
    json,
    "",
  ].join("\n");
}

function folderNodeToOutline(node: FolderNode, level = 0): string {
  const isRoot = level === 0 && node.name === "root";
  const currentLine = isRoot
    ? ""
    : `${"  ".repeat(level)}- ${node.kind === "section" ? `[${node.name}]` : node.name}${node.description ? ` - ${node.description}` : ""}`;

  const childLines =
    node.children?.flatMap((child) =>
      folderNodeToOutline(child, isRoot ? 0 : level + 1).split("\n"),
    ) ?? [];

  const lines = [currentLine, ...childLines].filter(Boolean);
  return lines.join("\n");
}
