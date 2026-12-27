import { withGateway } from "@/features/auth/server";
import { getContactsExportV1 } from "@/lib/api/handlers/contacts/export/handlers";

export const maxDuration = 300;

export const GET = withGateway(getContactsExportV1, {
  endpoint: "GET /v1/contacts/export",
  bucket: "exports",
});
