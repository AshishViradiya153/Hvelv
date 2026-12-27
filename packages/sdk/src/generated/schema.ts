export interface paths {
  "/agreements": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List Agreements
     * @description Agreement documents in the organization.
     */
    get: operations["listAgreements"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/agreements/options": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List Agreement Options
     * @description Lightweight agreement picker options.
     */
    get: operations["listAgreementOptions"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/agreements/{id}/acceptances": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List Agreement Acceptances
     * @description Viewer acceptances for an agreement document. Excluded-room acceptances are hidden; link-scoped keys → 404. Offset by default; a signed cursor (`cursor`/`starting_after`) switches to forward-only keyset mode.
     */
    get: operations["listAgreementAcceptances"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/api-keys": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List Api Keys
     * @description Session only; requires the `developers:api_keys` permission. Secrets are never returned.
     */
    get: operations["listApiKeys"];
    put?: never;
    /**
     * Create Api Key
     * @description Session only; requires the `developers:api_keys` permission. Returns `secret` once — store it, it is never shown again. Requires `Idempotency-Key`.
     */
    post: operations["createApiKey"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/api-keys/{id}": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get Api Key
     * @description Session only; requires the `developers:api_keys` permission.
     */
    get: operations["getApiKey"];
    put?: never;
    post?: never;
    /**
     * Revoke Api Key
     * @description Session only; requires the `developers:api_keys` permission. Revocation is immediate. Returns 204.
     */
    delete: operations["revokeApiKey"];
    options?: never;
    head?: never;
    /**
     * Update Api Key
     * @description Session only; requires the `developers:api_keys` permission.
     */
    patch: operations["updateApiKey"];
    trace?: never;
  };
  "/brand-kits": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List Brand Kits
     * @description Brand kits.
     */
    get: operations["listBrandKits"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/brand-kits/{id}": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get Brand Kit
     * @description Brand kit details.
     */
    get: operations["getBrandKit"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/collect-visits": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List Collect Visits
     * @description Organization collect-form visits.
     */
    get: operations["listCollectVisits"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/contacts/{viewerId}": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List Contact Visits
     * @description Visits history for one contact. Offset by default; `cursor` (from `nextCursor`) pages the default order by keyset.
     */
    get: operations["listContactVisits"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/contacts/{viewerId}/viewer": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get Contact
     * @description Contact record (ETag / 304).
     */
    get: operations["getContact"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/content": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List Content
     * @description Library/personal content nodes (offset paginated).
     */
    get: operations["listContent"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/datarooms": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List Datarooms
     * @description List. Dataroom-scoped keys only see allowlisted rooms; link-scoped keys cannot list.
     */
    get: operations["listDatarooms"];
    put?: never;
    /**
     * Create Dataroom
     * @description Create a dataroom. Requires `Idempotency-Key`. Narrowed keys cannot create.
     */
    post: operations["createDataroom"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/datarooms/{id}": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get Dataroom
     * @description A single data room. `?expand=owner` embeds the owner member ({id, name, image}); `?fields=` projects top-level keys. Out-of-scope → 404.
     */
    get: operations["getDataroom"];
    put?: never;
    post?: never;
    /**
     * Delete Dataroom
     * @description Archive a dataroom (soft delete). Requires `datarooms:manage`. PATCH with `isArchived=false` restores it. Returns 204.
     */
    delete: operations["deleteDataroom"];
    options?: never;
    head?: never;
    /**
     * Update Dataroom
     * @description Update dataroom settings / archive. Out-of-scope → 404.
     */
    patch: operations["updateDataroom"];
    trace?: never;
  };
  "/datarooms/{id}/access": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get Dataroom Access
     * @description Member access/exclusion list for a dataroom.
     */
    get: operations["getDataroomAccess"];
    put?: never;
    /**
     * Update Dataroom Access
     * @description Exclude or restore a member's access to a dataroom. Requires `Idempotency-Key`.
     */
    post: operations["updateDataroomAccess"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/datarooms/{id}/analytics/most-visited": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List Dataroom Most Visited
     * @description Most-visited documents for a dataroom. `?expand=document` embeds slim target documents; `?fields=` projects top-level keys. Includes engagement totals.
     */
    get: operations["listDataroomMostVisited"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/datarooms/{id}/analytics/overview": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get Dataroom Analytics Overview
     * @description Aggregate engagement for a dataroom. Out-of-scope keys → 404. Optional `groupId` narrows to a room group.
     */
    get: operations["getDataroomAnalyticsOverview"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/datarooms/{id}/analytics/recent-visits": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List Dataroom Recent Visits
     * @description listDataroomRecentVisits.
     */
    get: operations["listDataroomRecentVisits"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/datarooms/{id}/analytics/recent-visits/viewers": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List Dataroom Recent Visit Viewers
     * @description Viewer filter options for recent visits.
     */
    get: operations["listDataroomRecentVisitViewers"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/datarooms/{id}/analytics/viewers": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List Dataroom Analytics Viewers
     * @description Unique viewers for a dataroom. Out-of-scope keys → 404.
     */
    get: operations["listDataroomAnalyticsViewers"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/datarooms/{id}/analytics/viewers/targets": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List Dataroom Viewer Targets
     * @description listDataroomViewerTargets.
     */
    get: operations["listDataroomViewerTargets"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/datarooms/{id}/detail": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get Dataroom Detail
     * @description Rich dashboard dataroom DTO (fat detail shape).
     */
    get: operations["getDataroomDetail"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/datarooms/{id}/documents": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List Dataroom Documents
     * @description Content list for a dataroom (dashboard DTO shape).
     */
    get: operations["listDataroomDocuments"];
    put?: never;
    /**
     * Add Dataroom Documents
     * @description Add library documents to a dataroom. Requires `Idempotency-Key`.
     */
    post: operations["addDataroomDocuments"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/datarooms/{id}/documents/count": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get Room Document Count
     * @description getRoomDocumentCount.
     */
    get: operations["getRoomDocumentCount"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/datarooms/{id}/links/{linkId}/permissions": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get Dataroom Link Permissions
     * @description getDataroomLinkPermissions.
     */
    get: operations["getDataroomLinkPermissions"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/datarooms/{id}/nodes": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /**
     * Create Room Node
     * @description createRoomNode.
     */
    post: operations["createRoomNode"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/datarooms/{id}/nodes/breadcrumb": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get Room Breadcrumbs
     * @description getRoomBreadcrumbs.
     */
    get: operations["getRoomBreadcrumbs"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/datarooms/{id}/nodes/rebalance": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /**
     * Rebalance Room Nodes
     * @description rebalanceRoomNodes.
     */
    post: operations["rebalanceRoomNodes"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/datarooms/{id}/nodes/tree": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get Dataroom Nodes Tree
     * @description Room folder tree: root at no parent, children with `?parentId=`, flat list with `?all=1`.
     */
    get: operations["getDataroomNodesTree"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/datarooms/{id}/nodes/{nodeId}": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    post?: never;
    /**
     * Trash Room Node
     * @description trashRoomNode.
     */
    delete: operations["trashRoomNode"];
    options?: never;
    head?: never;
    /**
     * Update Room Node
     * @description updateRoomNode.
     */
    patch: operations["updateRoomNode"];
    trace?: never;
  };
  "/datarooms/{id}/nodes/{nodeId}/restore": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /**
     * Restore Room Node
     * @description restoreRoomNode.
     */
    post: operations["restoreRoomNode"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/datarooms/{id}/questions": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List Dataroom Questions
     * @description Q&A questions for a dataroom (dashboard DTO shape).
     */
    get: operations["listDataroomQuestions"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/datarooms/{id}/questions/{questionId}": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get Dataroom Question
     * @description Single Q&A question.
     */
    get: operations["getDataroomQuestion"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/datarooms/{id}/questions/{questionId}/answers": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List Question Answers
     * @description Answers for a Q&A question.
     */
    get: operations["listQuestionAnswers"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/datarooms/{id}/tasks": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List Dataroom Tasks
     * @description Board sections and items for a dataroom (dashboard DTO shape).
     */
    get: operations["listDataroomTasks"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/datarooms/{id}/tasks/comments": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List Dataroom Task Comments
     * @description Board item comments for a dataroom.
     */
    get: operations["listDataroomTaskComments"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/datarooms/{id}/tasks/subtasks": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List Dataroom Subtasks
     * @description Board subtasks for a dataroom.
     */
    get: operations["listDataroomSubtasks"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/datarooms/{id}/visits": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List Dataroom Visits
     * @description Recent visits for a dataroom. Includes engagement totals.
     */
    get: operations["listDataroomVisits"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/datarooms/{id}/visits/{viewId}/documents": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List Dataroom Visit Documents
     * @description Documents opened within a dataroom visit session. Path `viewId` is the room session; each row's `viewId` is the per-document view. Unknown session `viewId` → 404. Out-of-scope / link-scoped keys → 404. Optional `start`/`end` are ISO-8601 (omit both for all-time).
     */
    get: operations["listDataroomVisitDocuments"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/documents": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List Documents
     * @description Newest first; page with `limit` + `cursor`. Dataroom-scoped keys must pass `?dataroomId=`; link-scoped keys cannot list.
     */
    get: operations["listDocuments"];
    put?: never;
    /**
     * Create Document
     * @description Step 2 of an upload: turn a finished upload into a library document. The stored size must match the declared one (422 otherwise); an upload finalizes once (409 after). A failed finalize leaves the upload usable until it expires. Returns the document; `processing` versions become ready asynchronously. Requires `Idempotency-Key`. Link- and dataroom-scoped keys cannot create library documents.
     */
    post: operations["createDocument"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/documents/bulk": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /**
     * Create Documents Bulk
     * @description Create documents from already-uploaded objects. Requires `Idempotency-Key`.
     */
    post: operations["createDocumentsBulk"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/documents/by-ids": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List Documents By Ids
     * @description Accessible documents by id (ETag / 304).
     */
    get: operations["listDocumentsByIds"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/documents/count": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get Document Count
     * @description Organization document placement count.
     */
    get: operations["getDocumentCount"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/documents/{id}": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get Document
     * @description Single document. `?expand=primaryVersion` embeds the primary version; `?fields=` projects top-level keys. Dataroom-scoped keys may only fetch documents placed in allowed rooms; link-scoped keys may only fetch the document their link targets (versions endpoints reject link-scoped keys).
     */
    get: operations["getDocument"];
    put?: never;
    post?: never;
    /**
     * Delete Document
     * @description Archive a document to trash (LIBRARY placement, matching session DELETE semantics). Requires `library:delete` and an unnarrowed key; link- and data-room-narrowed keys → 404. Returns 204.
     */
    delete: operations["deleteDocument"];
    options?: never;
    head?: never;
    /**
     * Update Document
     * @description Rename or toggle downloadOnly. Out-of-scope → 404.
     */
    patch: operations["updateDocument"];
    trace?: never;
  };
  "/documents/{id}/acceptances": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List Document Acceptances
     * @description Agreement acceptances for a document.
     */
    get: operations["listDocumentAcceptances"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/documents/{id}/analytics/engaged-viewers": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get Document Engaged Viewers
     * @description getDocumentEngagedViewers.
     */
    get: operations["getDocumentEngagedViewers"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/documents/{id}/analytics/viewer-view-ids": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List Document Viewer View Ids
     * @description View ids for selected viewers (requires viewerEmails or verifiedOnly).
     */
    get: operations["listDocumentViewerViewIds"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/documents/{id}/analytics/viewers": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List Document Analytics Viewers
     * @description listDocumentAnalyticsViewers.
     */
    get: operations["listDocumentAnalyticsViewers"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/documents/{id}/detail": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get Document Detail
     * @description Rich dashboard document DTO (fat detail shape).
     */
    get: operations["getDocumentDetail"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/documents/{id}/link-clicks": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get Document Link Clicks
     * @description Tracked link-click metrics for a document.
     */
    get: operations["getDocumentLinkClicks"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/documents/{id}/pages": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get Document Pages
     * @description Rendered page list with signed URLs.
     */
    get: operations["getDocumentPages"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/documents/{id}/permissions": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get Document Permissions
     * @description Per-node permission matrix for a document.
     */
    get: operations["getDocumentPermissions"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/documents/{id}/preview": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get Document Preview
     * @description Inline preview stream for a document version.
     */
    get: operations["getDocumentPreview"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/documents/{id}/restore": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /**
     * Restore Document
     * @description Restore a trashed library document. Requires `Idempotency-Key`. Narrowed (link/room) keys → 404.
     */
    post: operations["restoreDocument"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/documents/{id}/version/{versionNumber}/analytics": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get Document Version Analytics
     * @description getDocumentVersionAnalytics.
     */
    get: operations["getDocumentVersionAnalytics"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/documents/{id}/version/{versionNumber}/average-page-duration": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get Version Average Page Duration
     * @description getVersionAveragePageDuration.
     */
    get: operations["getVersionAveragePageDuration"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/documents/{id}/version/{versionNumber}/breakdown": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get Version Breakdown
     * @description getVersionBreakdown.
     */
    get: operations["getVersionBreakdown"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/documents/{id}/version/{versionNumber}/core-metrics": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get Version Core Metrics
     * @description getVersionCoreMetrics.
     */
    get: operations["getVersionCoreMetrics"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/documents/{id}/version/{versionNumber}/downloads-over-time": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get Document Downloads Over Time
     * @description getDocumentDownloadsOverTime.
     */
    get: operations["getDocumentDownloadsOverTime"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/documents/{id}/version/{versionNumber}/playback-dropoff": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get Version Playback Dropoff
     * @description getVersionPlaybackDropoff.
     */
    get: operations["getVersionPlaybackDropoff"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/documents/{id}/version/{versionNumber}/views-over-time": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get Document Views Over Time
     * @description getDocumentViewsOverTime.
     */
    get: operations["getDocumentViewsOverTime"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/documents/{id}/versions": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List Document Versions
     * @description Versions, newest first. Out-of-scope → 404.
     */
    get: operations["listDocumentVersions"];
    put?: never;
    /**
     * Add Document Version
     * @description Finalize an upload (see POST /uploads) as the new primary version. Must match the document's file type (422 otherwise). Requires `Idempotency-Key`. Out-of-scope → 404.
     */
    post: operations["addDocumentVersion"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/documents/{id}/versions/{versionId}": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get Document Version
     * @description Single version with processing status. Out-of-scope → 404.
     */
    get: operations["getDocumentVersion"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/documents/{id}/versions/{versionId}/restore": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /**
     * Restore Document Version
     * @description Make an existing processed version primary without deleting history. Requires Business plan, `Idempotency-Key` and `If-Match`. Narrowed (link/room) keys → 404. Agreements and pending submissions → 409.
     */
    post: operations["restoreDocumentVersion"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/documents/{id}/visit-rooms": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List Document Visit Rooms
     * @description Datarooms this document was viewed in.
     */
    get: operations["listDocumentVisitRooms"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/documents/{id}/visits": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List Document Visits
     * @description Visits for a document. Dataroom-scoped keys only see visits whose `dataRoomId` is in the key allowlist (and only documents present in an allowed room); link-scoped keys → 404 (use GET /links/{id}/visits). Optional `since`/`until` are ISO-8601.
     */
    get: operations["listDocumentVisits"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/domains": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List Domains
     * @description Custom domains with link counts. Cursor pagination (`limit` + `cursor`, `order=asc|desc` on createdAt).
     */
    get: operations["listDomains"];
    put?: never;
    /**
     * Create Domain
     * @description Add a custom domain. Requires `Idempotency-Key`.
     */
    post: operations["createDomain"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/domains/domain-connect": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Resolve Domain Connect
     * @description Resolve a Domain Connect callback `state` to the connected domain slug. Single-use.
     */
    get: operations["resolveDomainConnect"];
    put?: never;
    /**
     * Start Domain Connect
     * @description Start Vercel Domain Connect: returns a signed `applyUrl` to hand to the DNS provider. Requires `Idempotency-Key`.
     */
    post: operations["startDomainConnect"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/domains/{domain}": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get Domain
     * @description Domain details by slug.
     */
    get: operations["getDomain"];
    put?: never;
    post?: never;
    /**
     * Delete Domain
     * @description Remove a custom domain. The domain is archived immediately and every link belonging to it is permanently deleted in the background (including stored watermark images); this action cannot be undone. Repeating DELETE on an already archived domain is idempotent and resumes an interrupted purge. Returns the domain slug.
     */
    delete: operations["deleteDomain"];
    options?: never;
    head?: never;
    /**
     * Update Domain
     * @description Rename a domain or change its expired/not-found URLs, primary or archived flags.
     */
    patch: operations["updateDomain"];
    trace?: never;
  };
  "/domains/{domain}/primary": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /**
     * Set Primary Domain
     * @description Make this the primary domain (must be verified). Requires `Idempotency-Key`.
     */
    post: operations["setPrimaryDomain"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/domains/{domain}/validate": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Validate Domain
     * @description Availability check: `available`, `invalid`, `conflict`, or `has site`.
     */
    get: operations["validateDomain"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/domains/{domain}/verify": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get Domain Verification
     * @description Read-only DNS verification status. Safe to poll; never mutates.
     */
    get: operations["getDomainVerification"];
    put?: never;
    /**
     * Verify Domain
     * @description Run verification now and return the fresh status. Requires `Idempotency-Key`.
     */
    post: operations["verifyDomain"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/errors": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get Error Catalogue
     * @description Published error catalogue (RFC 9457-flavored). Public, no auth, cached 5 minutes. Every runtime error body also carries additive `type`/`title`/`status`/`detail`/`instance` alongside `code`/`message`.
     */
    get: operations["getErrorCatalogue"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/folders": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List Folders
     * @description Library folders by default; pass `?dataroomId=` for room folders. Dataroom-scoped keys must pass `?dataroomId=`.
     */
    get: operations["listFolders"];
    put?: never;
    /**
     * Create Folder
     * @description Create a library folder, or a room folder when `dataroomId` is set. Requires `Idempotency-Key`.
     */
    post: operations["createFolder"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/folders/tree": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get Folder Tree
     * @description Folder tree: root at no parent, children with `?parentId=`, flat list with `?all=1`. `?space=personal` scopes to the caller.
     */
    get: operations["getFolderTree"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/folders/{id}": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get Folder
     * @description Single folder. `?fields=` projects top-level keys. Out-of-scope → 404.
     */
    get: operations["getFolder"];
    put?: never;
    post?: never;
    /**
     * Delete Folder
     * @description Soft-trash a library folder and its subtree. `Idempotency-Key` is optional; same-key retries replay 204. Returns 204.
     */
    delete: operations["deleteFolder"];
    options?: never;
    head?: never;
    /**
     * Update Folder
     * @description Rename and/or move a library folder. Dataroom folders must use room node APIs. `Idempotency-Key` is optional (dedupe when sent). Out-of-scope → 404.
     */
    patch: operations["updateFolder"];
    trace?: never;
  };
  "/folders/{id}/restore": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /**
     * Restore Folder
     * @description Restore a trashed library folder. Requires `Idempotency-Key`. Out-of-scope → 404.
     */
    post: operations["restoreFolder"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/groups": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List Groups
     * @description Newest first; page with `limit` + `cursor`. Dataroom-scoped keys must pass `?dataroomId=`; link-scoped keys cannot list.
     */
    get: operations["listGroups"];
    put?: never;
    /**
     * Create Group
     * @description Create a group. Requires `Idempotency-Key` and the `contacts:groups` permission. Narrowed keys may only create into allowed rooms.
     */
    post: operations["createGroup"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/groups/{id}": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get Group
     * @description A single group. Out-of-scope → 404.
     */
    get: operations["getGroup"];
    put?: never;
    post?: never;
    /**
     * Delete Group
     * @description Archive a group (default) or permanently delete an archived group and every link assigned to it with `?permanent=true`. Requires the `contacts:groups` permission. Returns 204.
     */
    delete: operations["deleteGroup"];
    options?: never;
    head?: never;
    /**
     * Update Group
     * @description Rename or toggle group visibility. Set `isArchived` to archive or restore a group; it cannot be combined with other fields. Out-of-scope → 404.
     */
    patch: operations["updateGroup"];
    trace?: never;
  };
  "/groups/{id}/detail": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get Group Detail
     * @description Fat group repr for the dashboard (counts, tagIds, allow-list fields). Out-of-scope → 404.
     */
    get: operations["getGroupDetail"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/groups/{id}/members": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List Group Members
     * @description Group members, most recently added first. Out-of-scope → 404.
     */
    get: operations["listGroupMembers"];
    put?: never;
    /**
     * Add Group Member
     * @description Add a viewer to a group. Requires `Idempotency-Key`. Out-of-scope → 404.
     */
    post: operations["addGroupMember"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/groups/{id}/members/{viewerId}": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    post?: never;
    /**
     * Remove Group Member
     * @description Remove a viewer from a group. Returns 204.
     */
    delete: operations["removeGroupMember"];
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/groups/{id}/permissions": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get Group Permissions
     * @description Per-folder/document permission grid for a group. Out-of-scope → 404.
     */
    get: operations["getGroupPermissions"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    /**
     * Update Group Permissions
     * @description Replace per-folder/document permissions for a group. Requires `contacts:groups` and the `links:permissions` permission. Returns the count of changed permissions.
     */
    patch: operations["updateGroupPermissions"];
    trace?: never;
  };
  "/invitations": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List Invitations
     * @description Pending invitations. Requires `members:invite`.
     */
    get: operations["listInvitations"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/invitations/{id}/cancel": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /**
     * Cancel Invitation
     * @description Cancel a pending invitation. Requires `Idempotency-Key`.
     */
    post: operations["cancelInvitation"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/invitations/{id}/role": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /**
     * Update Invitation Role
     * @description Change a pending invitation's role. Requires `Idempotency-Key`.
     */
    post: operations["updateInvitationRole"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/link-invitation-settings": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get Link Invitation Settings
     * @description Organization link-invitation settings.
     */
    get: operations["getLinkInvitationSettings"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/link-invitation-templates": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List Link Invitation Templates
     * @description Invitation email templates.
     */
    get: operations["listLinkInvitationTemplates"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/link-invitation-templates/{id}": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get Link Invitation Template
     * @description One invitation template with content.
     */
    get: operations["getLinkInvitationTemplate"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/link-presets": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List Link Presets
     * @description Link presets (dashboard DTO shape).
     */
    get: operations["listLinkPresets"];
    put?: never;
    /**
     * Create Link Preset
     * @description Create a link preset. Requires `Idempotency-Key`.
     */
    post: operations["createLinkPreset"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/link-presets/{id}": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get Link Preset
     * @description Link preset details.
     */
    get: operations["getLinkPreset"];
    put?: never;
    post?: never;
    /**
     * Delete Link Preset
     * @description Delete a link preset.
     */
    delete: operations["deleteLinkPreset"];
    options?: never;
    head?: never;
    /**
     * Update Link Preset
     * @description Update a link preset.
     */
    patch: operations["updateLinkPreset"];
    trace?: never;
  };
  "/links": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List Links
     * @description Newest first; page with `limit` + `cursor`. Dataroom-scoped keys must pass `?dataroomId=`; link-scoped keys cannot list.
     */
    get: operations["listLinks"];
    put?: never;
    /**
     * Create Link
     * @description Create a document or dataroom link. Requires `Idempotency-Key`. Dataroom-scoped keys may only create into allowed rooms; link-scoped keys cannot create.
     */
    post: operations["createLink"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/links/check-slug": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Check Link Slug
     * @description Check slug availability on a domain.
     */
    get: operations["checkLinkSlug"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/links/views-count": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get Links Views Count
     * @description View counts keyed by link id for a document or dataroom.
     */
    get: operations["getLinksViewsCount"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/links/{id}": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get Link
     * @description Single link, identical representation to list rows. `?expand=document,dataroom` embeds slim sub-objects; `?fields=` projects top-level keys. Link-scoped keys may only fetch their own ids.
     */
    get: operations["getLink"];
    put?: never;
    post?: never;
    /**
     * Delete Link
     * @description Archive a link (soft-delete). Returns 204.
     */
    delete: operations["deleteLink"];
    options?: never;
    head?: never;
    /**
     * Update Link
     * @description Update link fields (including `isArchived`). Link-scoped keys may only patch their own ids.
     */
    patch: operations["updateLink"];
    trace?: never;
  };
  "/links/{id}/collect-visits": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List Link Collect Visits
     * @description Collect-form visits for a link.
     */
    get: operations["listLinkCollectVisits"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/links/{id}/custom-fields/responses": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List Link Custom Field Responses
     * @description Custom-field responses for a collect link.
     */
    get: operations["listLinkCustomFieldResponses"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/links/{id}/custom-fields/responses/{viewId}": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get Link Custom Field Response
     * @description One view's custom-field response.
     */
    get: operations["getLinkCustomFieldResponse"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/links/{id}/detail": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get Link Detail
     * @description Rich dashboard link DTO (fat detail shape).
     */
    get: operations["getLinkDetail"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/links/{id}/duplicate": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /**
     * Duplicate Link
     * @description Duplicate a link (the copy fires `link.duplicated` only). Requires `Idempotency-Key`.
     */
    post: operations["duplicateLink"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/links/{id}/invitation-campaigns": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List Link Invitation Campaigns
     * @description Invitation campaigns for a link.
     */
    get: operations["listLinkInvitationCampaigns"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/links/{id}/invitation-campaigns/{campaignId}": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get Link Invitation Campaign
     * @description One invitation campaign for editing.
     */
    get: operations["getLinkInvitationCampaign"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/links/{id}/invitations": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List Link Invitations
     * @description Invitation recipients for a link (cursor via `after`).
     */
    get: operations["listLinkInvitations"];
    put?: never;
    /**
     * Create Invitation
     * @description Invite recipients to a link (sends immediately). Requires `Idempotency-Key`. Out-of-scope → 404.
     */
    post: operations["createInvitation"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/links/{id}/permissions": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get Link Permissions
     * @description Explicit node grants for a dataroom link. Out-of-scope → 404.
     */
    get: operations["getLinkPermissions"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    /**
     * Update Link Permissions
     * @description Batch-apply link permissions (default grants delete the row). Returns the resulting grants plus an update count.
     */
    patch: operations["updateLinkPermissions"];
    trace?: never;
  };
  "/links/{id}/retarget": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /**
     * Retarget Link
     * @description Point a link at a different library document. URL identity and access settings stay the same; dataroom links cascade to child links. Requires `Idempotency-Key`.
     */
    post: operations["retargetLink"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/links/{id}/visits": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List Link Visits
     * @description Visits for a link. Dataroom-scoped keys only see links in allowed rooms.
     */
    get: operations["listLinkVisits"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/members": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List Members
     * @description Members of the organization bound to the calling key.
     */
    get: operations["listMembers"];
    put?: never;
    /**
     * Invite Member
     * @description Invite a member by email. Requires `Idempotency-Key`.
     */
    post: operations["inviteMember"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/members/options": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List Member Options
     * @description Lightweight member picker options.
     */
    get: operations["listMemberOptions"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/members/{id}": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    post?: never;
    /**
     * Remove Member
     * @description Remove a member (owned content is reassigned to the owner).
     */
    delete: operations["removeMember"];
    options?: never;
    head?: never;
    /**
     * Update Member Role
     * @description Assign a new role to a member.
     */
    patch: operations["updateMemberRole"];
    trace?: never;
  };
  "/members/{id}/content": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get Member Owned Content
     * @description Content owned by a member (transfer preview).
     */
    get: operations["getMemberOwnedContent"];
    put?: never;
    /**
     * Transfer Member Content
     * @description Transfer a member's owned content to the owner. Requires `Idempotency-Key`.
     */
    post: operations["transferMemberContent"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/nodes": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /**
     * Create Node
     * @description createNode.
     */
    post: operations["createNode"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/nodes/breadcrumb": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get Node Breadcrumbs
     * @description Folder breadcrumb chain (library or personal space).
     */
    get: operations["getNodeBreadcrumbs"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/nodes/count": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get Node Count
     * @description Organization folder count (plan pool).
     */
    get: operations["getNodeCount"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/nodes/{id}": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    post?: never;
    /**
     * Trash Node
     * @description trashNode.
     */
    delete: operations["trashNode"];
    options?: never;
    head?: never;
    /**
     * Update Node
     * @description updateNode.
     */
    patch: operations["updateNode"];
    trace?: never;
  };
  "/nodes/{id}/restore": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /**
     * Restore Node
     * @description restoreNode.
     */
    post: operations["restoreNode"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/notifications": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List Notifications
     * @description The calling user's notification feed. Forward-only keyset cursor via `cursorCreatedAt`/`cursorId`/`cursorSig`.
     */
    get: operations["listNotifications"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/notifications/delete": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /**
     * Delete Notifications
     * @description Delete notifications by ids, or all (optionally by category).
     */
    post: operations["deleteNotifications"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/notifications/preferences": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get Notification Preferences
     * @description The calling user's notification channel preferences.
     */
    get: operations["getNotificationPreferences"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    /**
     * Update Notification Preference
     * @description Set in-app/email channels for one notification kind (at least one channel).
     */
    patch: operations["updateNotificationPreference"];
    trace?: never;
  };
  "/notifications/read": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /**
     * Mark Notifications Read
     * @description Mark notifications read by ids, or all (optionally by category).
     */
    post: operations["markNotificationsRead"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/notifications/seen": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /**
     * Mark Notifications Seen
     * @description Mark notifications seen by ids, or all (optionally by category).
     */
    post: operations["markNotificationsSeen"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/notifications/unread": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /**
     * Mark Notifications Unread
     * @description Mark specific notifications unread.
     */
    post: operations["markNotificationsUnread"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/notifications/unread-count": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get Unread Notification Count
     * @description Unread notification count for the calling user.
     */
    get: operations["getUnreadNotificationCount"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/organizations/current": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get Current Organization
     * @description Organization bound to the calling key.
     */
    get: operations["getCurrentOrganization"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    /**
     * Update Current Organization
     * @description Update organization settings (`name, slug, logo, description, brandUrl, socialLinks, timezone`). Requires the Admin or Owner role. Unknown fields are rejected.
     */
    patch: operations["updateCurrentOrganization"];
    trace?: never;
  };
  "/tags": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List Tags
     * @description Organization tags (dashboard DTO shape).
     */
    get: operations["listTags"];
    put?: never;
    /**
     * Create Tag
     * @description Create a tag. Requires `Idempotency-Key`.
     */
    post: operations["createTag"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/tags/{id}": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get Tag
     * @description Tag details.
     */
    get: operations["getTag"];
    put?: never;
    post?: never;
    /**
     * Delete Tag
     * @description Delete a tag.
     */
    delete: operations["deleteTag"];
    options?: never;
    head?: never;
    /**
     * Update Tag
     * @description Update a tag.
     */
    patch: operations["updateTag"];
    trace?: never;
  };
  "/upload-image": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /**
     * Upload Image
     * @description Upload a prepared image (multipart `image` file plus `imageType`/`imageSubtype` text fields) and return its hosted URL. Requires `Idempotency-Key` and the `library:upload` permission.
     */
    post: operations["uploadImage"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/uploads": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /**
     * Create Upload
     * @description Step 1 of an upload. Declare the file; the response carries presigned PUT URLs (one for files up to 100 MiB, else 100 MiB parts) and an `uploadId`. PUT each part's exact bytes with `headers`, then finalize with POST /documents or POST /documents/{id}/versions before `expiresAt`. Bytes never pass through this API, so any plan size works. Plan size and file-type limits apply here (403 `exceeded_limit`). Requires `Idempotency-Key` — a retry with the same key replays the same `uploadId` instead of creating an orphan upload.
     */
    post: operations["createUpload"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/viewers": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List Viewers
     * @description Newest first; page with `limit` + `cursor`. Dataroom-scoped keys must pass `?dataroomId=`; link-scoped keys cannot list.
     */
    get: operations["listViewers"];
    put?: never;
    /**
     * Create Viewer
     * @description Create a contact (or return the existing one for the email). Requires `Idempotency-Key`.
     */
    post: operations["createViewer"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/viewers/{id}": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get Viewer
     * @description Single viewer. Out-of-scope → 404.
     */
    get: operations["getViewer"];
    put?: never;
    post?: never;
    /**
     * Delete Viewer
     * @description Archive a viewer. Narrowed (link/room) keys → 404. Returns 204. Invitations happen via POST /links/{id}/invitations.
     */
    delete: operations["deleteViewer"];
    options?: never;
    head?: never;
    /**
     * Update Viewer
     * @description Update a viewer's name or archive flag. Narrowed (link/room) keys → 404.
     */
    patch: operations["updateViewer"];
    trace?: never;
  };
  "/viewers/{id}/invitations": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List Viewer Invitations
     * @description Invitations sent to a contact.
     */
    get: operations["listViewerInvitations"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/viewers/{id}/visits": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List Viewer Visits
     * @description Visit history for a contact. Offset by default; `cursor` (from `nextCursor`) pages the default order by keyset. Narrowed keys → 404.
     */
    get: operations["listViewerVisits"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/visits/{viewId}/link-clicks": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get Visit Link Clicks
     * @description Tracked link clicks for a view.
     */
    get: operations["getVisitLinkClicks"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/visits/{viewId}/page-duration": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get Visit Page Duration
     * @description Per-page dwell time for a view.
     */
    get: operations["getVisitPageDuration"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/visits/{viewId}/playback-segments": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get Visit Playback Segments
     * @description Video playback segments for a view.
     */
    get: operations["getVisitPlaybackSegments"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/visits/{viewId}/user-agent": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get Visit User Agent
     * @description Device/browser/OS/geo breakdown for a view.
     */
    get: operations["getVisitUserAgent"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/watermark-configs": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List Watermark Configs
     * @description Watermark preset catalog (ETag / 304).
     */
    get: operations["listWatermarkConfigs"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/webhooks": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List Webhooks
     * @description Webhook endpoints, newest first. Requires the admin role.
     */
    get: operations["listWebhooks"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/webhooks/dead-letters": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List Dead Letters
     * @description Outbox rows that exhausted relay attempts, newest first (max 100).
     */
    get: operations["listDeadLetters"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/webhooks/events": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List Webhook Events
     * @description Catalog of concrete webhook events (60) by object, signing scheme, and payload `apiVersion`. Use this to validate `operations` patterns offline; patterns are `object.action`, `object.*`, `*.action`, or `*.*`.
     */
    get: operations["listWebhookEvents"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/webhooks/{id}": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get Webhook
     * @description Webhook endpoint details. Out-of-scope → 404.
     */
    get: operations["getWebhook"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/webhooks/{id}/deliveries": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List Webhook Deliveries
     * @description Delivery history for an endpoint, newest first.
     */
    get: operations["listWebhookDeliveries"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/webhooks/{id}/deliveries/{deliveryId}": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get Webhook Delivery
     * @description Single delivery detail: status, HTTP status, error, body previews (≤2000 chars), content hashes, and target URL.
     */
    get: operations["getWebhookDelivery"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/workbench/labels": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get Workbench Tab Labels
     * @description Batched tab labels keyed by target id.
     */
    get: operations["getWorkbenchTabLabels"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
}
export type webhooks = Record<string, never>;
export interface components {
  schemas: {
    /**
     * @example {
     *       "error": {
     *         "code": "not_found",
     *         "message": "Resource not found.",
     *         "requestId": "req_01HXYZEXAMPLE"
     *       }
     *     }
     */
    Error: {
      error: {
        /** @description Runtime error code. See `/errors` for the catalogue; `image_*` are internal proxy codes and billing action codes may appear as `billing.*`. */
        code: string;
        message: string;
        /** @description Every invalid field (422). */
        details?: {
          /** @description Dot path of the field; empty for the whole body. */
          path: string;
          code: string;
          message: string;
        }[];
        requestId?: string;
        /** @description RFC 9457 stable URI */
        type?: string;
        /** @description RFC 9457 human summary */
        title?: string;
        /** @description Mirrors the HTTP status */
        status?: number;
        /** @description Same as message. */
        detail?: string;
        /** @description The requestId. */
        instance?: string;
      };
    };
    /**
     * @description Webhook request body. The delivery id is the `webhook-id` header.
     * @example {
     *       "type": "link.created",
     *       "eventId": "01900000-0000-7000-8000-000000000000",
     *       "timestamp": "2026-11-09T00:00:00.000Z",
     *       "apiVersion": "2026-11-01",
     *       "organizationId": "org_123",
     *       "webhookId": "wh_123",
     *       "data": {
     *         "link": {
     *           "id": "link_123",
     *           "linkType": "DOCUMENT_LINK"
     *         }
     *       }
     *     }
     */
    WebhookEvent: {
      /** @example link.created */
      type: string;
      /**
       * @description Stable per event; shared by every endpoint's delivery.
       * @example 01900000-0000-7000-8000-000000000000
       */
      eventId: string;
      /**
       * Format: date-time
       * @description When the change happened, not when it was sent.
       * @example 2026-11-09T00:00:00.000Z
       */
      timestamp: string;
      /** @example 2026-11-01 */
      apiVersion: string;
      /** @example org_123 */
      organizationId: string;
      /** @example wh_123 */
      webhookId: string;
      /** @description Event-specific payload (camelCase); the subject sits under its object name, e.g. `data.link`. */
      data: {
        [key: string]: unknown;
      };
      workspace?: {
        slug?: string;
        name?: string;
      };
      userId?: string;
      updatedFields?: string[];
    };
    FolderTreeNode: {
      id: string;
      name: string;
      parentId: string | null;
      children?: components["schemas"]["FolderTreeNode"][];
    };
  };
  responses: {
    /** @description Error */
    Error: {
      headers: {
        "X-Request-Id": components["headers"]["X-Request-Id"];
        "Hvelv-Version": components["headers"]["Hvelv-Version"];
        [name: string]: unknown;
      };
      content: {
        "application/json": components["schemas"]["Error"];
      };
    };
  };
  parameters: {
    /** @description Optional. The `ETag` from an earlier GET; returns 304 with no body when the representation is unchanged. `*` matches any existing representation. */
    IfNoneMatch: string;
  };
  requestBodies: never;
  headers: {
    /** @description API contract version stamped on every response. Clients may pin it with the `Hvelv-Version` request header; unknown values get `400`. */
    "Hvelv-Version": string;
    /** @description Strong validator for this representation. Send it as `If-None-Match` to revalidate; on versioned resources it also satisfies `If-Match` on writes. */
    ETag: string;
    /** @description Correlates this response with our logs; quote it to support. */
    "X-Request-Id": string;
    /** @description Requests allowed in the current window for this key and resource. */
    "X-RateLimit-Limit": number;
    /** @description Requests left in the current window. */
    "X-RateLimit-Remaining": number;
    /** @description Unix time (seconds) when the window resets. */
    "X-RateLimit-Reset": number;
    /** @description URL of the newly created resource (201 responses). */
    Location: string;
    /** @description Seconds to wait before retrying after a 429. */
    "Retry-After": number;
  };
  pathItems: never;
}
export type $defs = Record<string, never>;
export interface operations {
  listAgreements: {
    parameters: {
      query?: {
        page?: number;
        perPage?: number;
        includeAgreementIds?: string;
        isArchived?: "0" | "1" | "true" | "false";
        name?: string;
        agCf?: string;
        agCt?: string;
        agOwn?: string;
        agHl?: "0" | "1" | "true" | "false";
        sort?: string;
        timezone?: string;
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Agreements */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              agreements: {
                id: string;
                name: string;
                createdAt: string;
                updatedAt: string;
                isArchived: boolean;
                primaryProcessingStatus: string | null;
                document: {
                  id: string;
                  name: string;
                  type: string | null;
                  contentType: string | null;
                } | null;
                _count: {
                  links: number;
                };
              }[];
              total: number;
              pageCount: number;
              servedPage: number;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  listAgreementOptions: {
    parameters: {
      query?: {
        search?: string;
        includeIds?: string;
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Agreement options */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              agreements: {
                id: string;
                name: string;
                createdAt: string;
                updatedAt: string;
                isArchived: boolean;
                type: string | null;
                contentType: string | null;
              }[];
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  listAgreementAcceptances: {
    parameters: {
      query?: {
        page?: number;
        perPage?: number;
        cursor?: string;
        starting_after?: string;
        before?: string;
        ending_before?: string;
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Acceptances */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              acceptances: {
                id: string;
                viewerName: string | null;
                viewerEmail: string | null;
                acceptedAt: string;
                linkId: string | null;
                linkName: string | null;
                viewId: string;
                dataRoomId: string | null;
                dataRoomName: string | null;
                agreementDocumentId: string;
                agreementDocumentName: string | null;
                documentVersionId: string;
                versionNumber: number;
              }[];
              total: number;
              pageCount: number;
              servedPage: number;
              /** @description Cursor mode only; forward-only (`starting_after`). Absent in offset mode. */
              nextCursor?: string | null;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  listApiKeys: {
    parameters: {
      query?: {
        limit?: number;
        cursor?: string;
        starting_after?: string;
        ending_before?: string;
        before?: string;
        includeTotal?: "true" | "false";
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description API keys */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              organizationId: string;
              name: string;
              keyPrefix: string;
              /** @enum {string} */
              role: "admin";
              dataroomIds: string[] | null;
              linkIds: string[] | null;
              /**
               * @description `organization` keys outlive their creator; `personal` keys act as them.
               * @enum {string}
               */
              owner: "organization" | "personal";
              expiresAt: string | null;
              lastUsedAt: string | null;
              ipAllowlist: string[] | null;
              createdAt: string;
              updatedAt: string;
            }[];
            pagination: {
              /** @description Forward-direction cursor from the last served row: pass as `cursor`. Back pages always emit it so forward pagination can resume; null on the last forward page. */
              nextCursor: string | null;
              /**
               * @description Backward-direction cursor from the first served row: pass as `before`; null when there is no previous page.
               * @default null
               */
              prevCursor: string | null;
              hasMore: boolean;
              /**
               * @description `forward` follows the list's `order`; `back` walks against it.
               * @default forward
               * @enum {string}
               */
              direction: "forward" | "back";
            };
            /** @description Relay-style alias of the pagination cursors: `endCursor` mirrors `nextCursor`, `startCursor` mirrors `prevCursor` (both null when there is no page in that direction). Prefer `pagination.*`; `pageInfo` exists for Relay-compatible clients. */
            pageInfo: {
              hasNextPage: boolean;
              hasPreviousPage: boolean;
              startCursor: string | null;
              endCursor: string | null;
            };
            /** @description Present with `?includeTotal=true` when the list supplies a count. */
            totalCount?: number;
          };
        };
      };
      /** @description Authentication required (session) */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Session user is not an organization admin */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  createApiKey: {
    parameters: {
      query?: never;
      header: {
        "Hvelv-Version"?: string;
        "Idempotency-Key": string;
      };
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": {
          /**
           * @description `organization` keys act as their own machine user and keep working when the creator leaves. `personal` keys act as you and are revoked when you leave.
           * @default organization
           * @enum {string}
           */
          owner?: "organization" | "personal";
          /** @description Key label for the dashboard. */
          name: string;
          /** @description Key lifetime in days. Omit for no expiry. */
          expiresInDays?: number | null;
          /** @description Narrow to datarooms. Omit for all. */
          dataroomIds?: string[] | null;
          /** @description Narrow to links. Omit for all. */
          linkIds?: string[] | null;
          /** @description Allowed client IPs or CIDR ranges. Omit for any. */
          ipAllowlist?: string[] | null;
        };
      };
    };
    responses: {
      /** @description API key with one-time secret */
      201: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          Location: components["headers"]["Location"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              organizationId: string;
              name: string;
              keyPrefix: string;
              /** @enum {string} */
              role: "admin";
              dataroomIds: string[] | null;
              linkIds: string[] | null;
              /**
               * @description `organization` keys outlive their creator; `personal` keys act as them.
               * @enum {string}
               */
              owner: "organization" | "personal";
              expiresAt: string | null;
              lastUsedAt: string | null;
              ipAllowlist: string[] | null;
              createdAt: string;
              updatedAt: string;
              secret: string;
            };
          };
        };
      };
      /** @description Authentication required (session) */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Session user is not an organization admin */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Request body failed validation; `details` lists every invalid field */
      422: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  getApiKey: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description API key */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              organizationId: string;
              name: string;
              keyPrefix: string;
              /** @enum {string} */
              role: "admin";
              dataroomIds: string[] | null;
              linkIds: string[] | null;
              /**
               * @description `organization` keys outlive their creator; `personal` keys act as them.
               * @enum {string}
               */
              owner: "organization" | "personal";
              expiresAt: string | null;
              lastUsedAt: string | null;
              ipAllowlist: string[] | null;
              createdAt: string;
              updatedAt: string;
            };
          };
        };
      };
      /** @description Authentication required (session) */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Session user is not an organization admin */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  revokeApiKey: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Revoked */
      204: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description Authentication required (session) */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Session user is not an organization admin */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  updateApiKey: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": {
          /** @description Key label for the dashboard. */
          name?: string;
          /** @description New expiry (ISO timestamp). Null clears expiry. */
          expiresAt?: string | null;
          /** @description Narrow to datarooms. Null clears. */
          dataroomIds?: string[] | null;
          /** @description Narrow to links. Null clears. */
          linkIds?: string[] | null;
          /** @description Allowed client IPs or CIDR ranges. Null clears. */
          ipAllowlist?: string[] | null;
        };
      };
    };
    responses: {
      /** @description API key */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              organizationId: string;
              name: string;
              keyPrefix: string;
              /** @enum {string} */
              role: "admin";
              dataroomIds: string[] | null;
              linkIds: string[] | null;
              /**
               * @description `organization` keys outlive their creator; `personal` keys act as them.
               * @enum {string}
               */
              owner: "organization" | "personal";
              expiresAt: string | null;
              lastUsedAt: string | null;
              ipAllowlist: string[] | null;
              createdAt: string;
              updatedAt: string;
            };
          };
        };
      };
      /** @description Authentication required (session) */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Session user is not an organization admin */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Request body failed validation; `details` lists every invalid field */
      422: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  listBrandKits: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
      };
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Brand kits */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              brandKits: {
                id: string;
                name: string;
                isDefault: boolean;
                logo: string | null;
                banner: string | null;
                dataroomContentLayout: string;
                appearanceMode: string;
                showBanner: boolean;
                showFolderTree: boolean;
                showLastUpdatedDate: boolean;
                createdAt: string;
                updatedAt: string;
              }[];
              total: number;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  getBrandKit: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Brand kit */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              name: string;
              isDefault: boolean;
              logo: string | null;
              logoClickUrl: string | null;
              banner: string | null;
              authTitle: string | null;
              /** @enum {string} */
              dataroomContentLayout: "TABLE" | "GALLERY";
              /** @enum {string} */
              appearanceMode: "LIGHT" | "DARK" | "SYSTEM";
              showBanner: boolean;
              showFolderTree: boolean;
              showLastUpdatedDate: boolean;
              createdAt: string;
              updatedAt: string;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  listCollectVisits: {
    parameters: {
      query?: {
        page?: number;
        perPage?: number;
        since?: string;
        until?: string;
        sort?: string;
        viewer?: string;
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Collect visits */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              visits: {
                viewId: string;
                viewedAt: string;
                viewerName: string | null;
                viewerEmail: string | null;
                viewerId: string | null;
                isEmailVerified: boolean;
                isInternal: boolean;
                isAgreementAccepted: boolean;
                linkId: string;
                linkName: string | null;
                uploadCount: number;
                uploads: {
                  documentId: string;
                  name: string;
                  folderCrumbs: {
                    id: string;
                    name: string;
                  }[];
                  dataRoomId: string | null;
                  type: string | null;
                  contentType: string | null;
                  uploadedAt: string;
                  uploadedByEmail: string | null;
                }[];
              }[];
              total: number;
              pageCount: number;
              servedPage: number;
              hasMore?: boolean;
              cursor?: {
                viewedAt: string;
                viewId: string;
              };
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  listContactVisits: {
    parameters: {
      query?: {
        page?: number;
        perPage?: number;
        sort?: string;
        since?: string;
        until?: string;
        contentName?: string;
        cursor?: string;
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        viewerId: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Contact visits */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              visits: {
                id: string;
                contentName: string;
                contentId: string;
                /** @enum {string} */
                contentType: "document" | "dataroom" | "collect";
                viewDurationTotal: number;
                viewedAt: string;
                downloadedAt: string | null;
                viewCount: number;
                uploadCount: number;
                uploads: {
                  documentId: string;
                  name: string;
                  folderCrumbs: {
                    id: string;
                    name: string;
                  }[];
                  dataRoomId: string | null;
                  type: string | null;
                  contentType: string | null;
                  uploadedAt: string;
                  uploadedByEmail: string | null;
                }[];
                documentType: string | null;
                documentContentType: string | null;
                documentPageCount: number | null;
              }[];
              /** @description Matching rows; omitted on cursor pages read without a count. */
              total?: number;
              /** @description Pages at the requested size; omitted with `total`. */
              pageCount?: number;
              durationsIncomplete?: boolean;
              /** @description Duration sort was refused because the contact has more visits than can be ranked. */
              durationSortTruncated?: boolean;
              /** @description Keyset position for the next page (default order only). */
              nextCursor?: string;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  getContact: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
        /** @description Optional. The `ETag` from an earlier GET; returns 304 with no body when the representation is unchanged. `*` matches any existing representation. */
        "If-None-Match"?: components["parameters"]["IfNoneMatch"];
      };
      path: {
        viewerId: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Contact */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              email: string;
              verified: boolean;
              invitedAt: string | null;
              isInternal: boolean;
              isArchived: boolean;
              createdAt: string;
              updatedAt: string;
              lastViewerName: string | null;
              lastActivity: string | null;
              totalViews: number;
            };
          };
        };
      };
      /** @description Not modified. The cached representation is still valid; the response has no body. */
      304: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          ETag: components["headers"]["ETag"];
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  listContent: {
    parameters: {
      query?: {
        include?: string;
        space?: "personal" | "library";
        activeFilter?: "organization" | "deleted";
        folderId?: string;
        parentId?: string;
        tagId?: string[];
        timezone?: string;
        page?: number;
        perPage?: number;
        sort?: string;
        name?: string;
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Content nodes */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              items: ({
                nodeId: string;
              } & {
                [key: string]: unknown;
              })[];
              total: number;
              reachableTotal?: number;
              pageCount: number;
              servedPage: number;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  listDatarooms: {
    parameters: {
      query?: {
        limit?: number;
        cursor?: string;
        starting_after?: string;
        ending_before?: string;
        before?: string;
        includeTotal?: "true" | "false";
        isArchived?: "true" | "false";
        expand?: string;
        fields?: string;
        order?: "asc" | "desc";
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Datarooms */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              name: string;
              description: string | null;
              isArchived: boolean;
              enableQA: boolean;
              roomOnlyUploads: boolean;
              purposeType: string | null;
              customPurpose: string | null;
              documentCount: number;
              folderCount: number;
              createdAt: string;
              updatedAt: string;
              owner?: {
                id: string;
                name: string;
                image?: string;
              } | null;
            }[];
            pagination: {
              /** @description Forward-direction cursor from the last served row: pass as `cursor`. Back pages always emit it so forward pagination can resume; null on the last forward page. */
              nextCursor: string | null;
              /**
               * @description Backward-direction cursor from the first served row: pass as `before`; null when there is no previous page.
               * @default null
               */
              prevCursor: string | null;
              hasMore: boolean;
              /**
               * @description `forward` follows the list's `order`; `back` walks against it.
               * @default forward
               * @enum {string}
               */
              direction: "forward" | "back";
            };
            /** @description Relay-style alias of the pagination cursors: `endCursor` mirrors `nextCursor`, `startCursor` mirrors `prevCursor` (both null when there is no page in that direction). Prefer `pagination.*`; `pageInfo` exists for Relay-compatible clients. */
            pageInfo: {
              hasNextPage: boolean;
              hasPreviousPage: boolean;
              startCursor: string | null;
              endCursor: string | null;
            };
            /** @description Present with `?includeTotal=true` when the list supplies a count. */
            totalCount?: number;
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  createDataroom: {
    parameters: {
      query?: never;
      header: {
        "Hvelv-Version"?: string;
        "Idempotency-Key": string;
      };
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": {
          /** @description Dataroom name. */
          name: string;
          /** @description Optional description. */
          description?: string | null;
          /** @description Purpose type. */
          purposeType?: string | null;
          /** @description Custom purpose when type is Other. */
          customPurpose?: string | null;
        };
      };
    };
    responses: {
      /** @description Created dataroom */
      201: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          Location: components["headers"]["Location"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              name: string;
              description: string | null;
              isArchived: boolean;
              enableQA: boolean;
              roomOnlyUploads: boolean;
              purposeType: string | null;
              customPurpose: string | null;
              documentCount: number;
              folderCount: number;
              createdAt: string;
              updatedAt: string;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Request body failed validation; `details` lists every invalid field */
      422: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  getDataroom: {
    parameters: {
      query?: {
        expand?: string;
        fields?: string;
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Dataroom */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              name: string;
              description: string | null;
              isArchived: boolean;
              enableQA: boolean;
              roomOnlyUploads: boolean;
              purposeType: string | null;
              customPurpose: string | null;
              documentCount: number;
              folderCount: number;
              createdAt: string;
              updatedAt: string;
              owner?: {
                id: string;
                name: string;
                image?: string;
              } | null;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  deleteDataroom: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
        "Idempotency-Key"?: string;
        "If-Match"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Archived */
      204: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description `If-Match` no longer matches; GET and retry */
      412: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  updateDataroom: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
        "Idempotency-Key"?: string;
        "If-Match"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": {
          name?: string;
          description?: string | null;
          is_archived?: boolean;
          enable_qa?: boolean;
          room_only_uploads?: boolean;
          purpose_type?: string | null;
          custom_purpose?: string | null;
        };
      };
    };
    responses: {
      /** @description Dataroom */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              name: string;
              description: string | null;
              isArchived: boolean;
              enableQA: boolean;
              roomOnlyUploads: boolean;
              purposeType: string | null;
              customPurpose: string | null;
              documentCount: number;
              folderCount: number;
              createdAt: string;
              updatedAt: string;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description `If-Match` no longer matches; GET and retry */
      412: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Request body failed validation; `details` lists every invalid field */
      422: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  getDataroomAccess: {
    parameters: {
      query?: {
        page?: number;
        perPage?: number;
        sort?: string;
        user?: string;
        role?: ("owner" | "admin" | "member")[];
        access?: string[];
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Access list */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            members: {
              id: string;
              userId: string;
              /** @enum {string} */
              role: "owner" | "admin" | "member";
              createdAt: string;
              user: {
                id: string;
                name: string | null;
                email: string;
                image: string | null;
              };
              hasAccess: boolean;
              excluded: boolean;
            }[];
            total: number;
            pageCount: number;
            servedPage: number;
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  updateDataroomAccess: {
    parameters: {
      query?: never;
      header: {
        "Hvelv-Version"?: string;
        "Idempotency-Key": string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": {
          /** Format: uuid */
          userId: string;
          /** @enum {string} */
          action: "exclude" | "restore";
        };
      };
    };
    responses: {
      /** @description Updated */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            /** @constant */
            success: true;
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Request body failed validation; `details` lists every invalid field */
      422: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  listDataroomMostVisited: {
    parameters: {
      query?: {
        limit?: number;
        cursor?: string;
        starting_after?: string;
        ending_before?: string;
        before?: string;
        includeTotal?: "true" | "false";
        start?: string;
        end?: string;
        groupId?: string;
        sortId?:
          | "document"
          | "views"
          | "visitors"
          | "downloads"
          | "timeSpent"
          | "lastViewed";
        sortDesc?: "true" | "false";
        documentName?: string;
        expand?: string;
        fields?: string;
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Ranked documents + totals */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              documentId: string;
              documentName: string;
              documentType: string | null;
              documentContentType: string | null;
              views: number;
              visitors: number;
              /** @description Completed downloads of this document in the selected period. */
              downloads: number;
              /** @description Total engagement time in seconds. */
              timeSpentTotal: number;
              /** @description Average engagement time in seconds. */
              timeSpentAverage: number;
              lastViewed: string | null;
              document?: {
                id: string;
                name: string;
                pageCount: number | null;
                fileSize: number | null;
                downloadOnly: boolean;
                isArchived: boolean;
                viewsCount: number;
                createdAt: string;
                updatedAt: string;
              } | null;
            }[];
            pagination: {
              /** @description Forward-direction cursor from the last served row: pass as `cursor`. Back pages always emit it so forward pagination can resume; null on the last forward page. */
              nextCursor: string | null;
              /**
               * @description Backward-direction cursor from the first served row: pass as `before`; null when there is no previous page.
               * @default null
               */
              prevCursor: string | null;
              hasMore: boolean;
              /**
               * @description `forward` follows the list's `order`; `back` walks against it.
               * @default forward
               * @enum {string}
               */
              direction: "forward" | "back";
            };
            /** @description Relay-style alias of the pagination cursors: `endCursor` mirrors `nextCursor`, `startCursor` mirrors `prevCursor` (both null when there is no page in that direction). Prefer `pagination.*`; `pageInfo` exists for Relay-compatible clients. */
            pageInfo: {
              hasNextPage: boolean;
              hasPreviousPage: boolean;
              startCursor: string | null;
              endCursor: string | null;
            };
            /** @description Present with `?includeTotal=true` when the list supplies a count. */
            totalCount?: number;
            totals: {
              uniqueVisitors: number;
              views: number;
              /** @description Completed document downloads by viewers in the selected time period. */
              downloads: number;
              /** @description Total engagement time in seconds. */
              timeSpentSeconds: number;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  getDataroomAnalyticsOverview: {
    parameters: {
      query?: {
        start?: string;
        end?: string;
        groupId?: string;
        verifiedOnly?: "true" | "false";
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Overview metrics */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              /** @description Session-view events: a viewer who reloads the room counts again. The visits endpoint counts distinct sessions, so the two differ by design. */
              totalViews: number;
              /** @description Distinct viewers in scope, excluding anonymous visitors. */
              uniqueViewers: number;
              /** @description Document-view events across the room in scope. */
              documentsViewed: number;
              /** @description Completed document downloads by viewers in the selected time period. */
              downloads: number;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  listDataroomRecentVisits: {
    parameters: {
      query?: {
        page?: number;
        perPage?: number;
        sortId?: string;
        sortDesc?: "0" | "1" | "true" | "false";
        viewers?: string;
        verifiedOnly?: "0" | "1";
        cursor?: string;
        groupId?: string;
        linkId?: string;
        since?: string;
        until?: string;
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Recent visits */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              visits: {
                viewId: string;
                viewerId: string | null;
                viewerName: string | null;
                viewerEmail: string | null;
                linkId: string | null;
                isEmailVerified: boolean;
                isInternal: boolean;
                isAgreementAccepted: boolean;
                documentsVisited: number;
                documentIds: string[];
                downloads: number;
                uploadCount: number;
                uploads: {
                  documentId: string;
                  name: string;
                  folderCrumbs: {
                    id: string;
                    name: string;
                  }[];
                  dataRoomId: string | null;
                  type: string | null;
                  contentType: string | null;
                  uploadedAt: string;
                  uploadedByEmail: string | null;
                }[];
                firstVisited: string;
                lastVisited: string;
              }[];
              asOf: string;
              total: number;
              pageCount: number;
              servedPage: number;
              totalDownloads: number;
              totalUploads: number;
              uniqueViewers: number;
              totalDocumentsVisited: number;
              nextCursor?: string;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  listDataroomRecentVisitViewers: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Viewer options */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              options: {
                value: string;
                label: string;
              }[];
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  listDataroomAnalyticsViewers: {
    parameters: {
      query?: {
        limit?: number;
        cursor?: string;
        starting_after?: string;
        ending_before?: string;
        before?: string;
        includeTotal?: "true" | "false";
        start?: string;
        end?: string;
        groupId?: string;
        linkId?: string;
        verifiedOnly?: "true" | "false";
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Viewers */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              action: string;
              viewId: string;
              viewerId: string | null;
              viewerName: string | null;
              viewerEmail: string | null;
              visitedAt: string;
              isInternal: boolean;
              isEmailVerified: boolean;
              targetName: string | null;
              targetType: string | null;
              targetId: string | null;
              /** @description Whether the viewer accepted the agreement via clickwrap; this is not a drawn or cryptographic signature. */
              isAgreementAccepted: boolean;
            }[];
            pagination: {
              /** @description Forward-direction cursor from the last served row: pass as `cursor`. Back pages always emit it so forward pagination can resume; null on the last forward page. */
              nextCursor: string | null;
              /**
               * @description Backward-direction cursor from the first served row: pass as `before`; null when there is no previous page.
               * @default null
               */
              prevCursor: string | null;
              hasMore: boolean;
              /**
               * @description `forward` follows the list's `order`; `back` walks against it.
               * @default forward
               * @enum {string}
               */
              direction: "forward" | "back";
            };
            /** @description Relay-style alias of the pagination cursors: `endCursor` mirrors `nextCursor`, `startCursor` mirrors `prevCursor` (both null when there is no page in that direction). Prefer `pagination.*`; `pageInfo` exists for Relay-compatible clients. */
            pageInfo: {
              hasNextPage: boolean;
              hasPreviousPage: boolean;
              startCursor: string | null;
              endCursor: string | null;
            };
            /** @description Present with `?includeTotal=true` when the list supplies a count. */
            totalCount?: number;
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  listDataroomViewerTargets: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Viewer target options */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              options: {
                value: string;
                label: string;
              }[];
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  getDataroomDetail: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Dataroom detail */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              name: string;
              description: string | null;
              organizationId: string;
              isArchived: boolean;
              enableQA: boolean;
              roomOnlyUploads: boolean;
              purposeType: string | null;
              customPurpose: string | null;
              tags: string[];
              createdAt: string;
              updatedAt: string;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  listDataroomDocuments: {
    parameters: {
      query?: {
        activeFilter?: "organization" | "deleted";
        include?: string;
        parentId?: string;
        folderId?: string;
        parent_id?: string;
        folder_id?: string;
        tagId?: string;
        cp?: number;
        cpp?: number;
        cSt?: string;
        cNm?: string;
        cCf?: string;
        cCt?: string;
        dUId?: string;
        dUp?: "viewer" | "member";
        dTp?: string;
        dVs?: "viewed" | "unviewed";
        dLs?: "linked" | "unlinked";
        dAg?: "agreement" | "file";
        dLv?: "in" | "out";
        timezone?: string;
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Documents */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              items: (
                | {
                    nodeId: string;
                    name: string;
                    parentId: string | null;
                    position: string;
                    indexNumber: number | null;
                    createdAt: string;
                    deletedAt: string | null;
                    owner: {
                      id: string;
                      name: string | null;
                      email: string;
                      image: string | null;
                    } | null;
                    uploadedByViewer: {
                      id: string;
                      email: string;
                    } | null;
                    tagIds: string[];
                    /** @constant */
                    kind: "folder";
                    subtreeCounts: {
                      documents: number;
                      folders: number;
                    };
                  }
                | {
                    nodeId: string;
                    name: string;
                    parentId: string | null;
                    position: string;
                    indexNumber: number | null;
                    createdAt: string;
                    deletedAt: string | null;
                    owner: {
                      id: string;
                      name: string | null;
                      email: string;
                      image: string | null;
                    } | null;
                    uploadedByViewer: {
                      id: string;
                      email: string;
                    } | null;
                    tagIds: string[];
                    /** @constant */
                    kind: "document";
                    documentId: string;
                    type: string | null;
                    contentType: string | null;
                    pageCount: number | null;
                    convertedPdfPath: string | null;
                    isAgreement: boolean;
                    libraryVisible: boolean;
                    downloadOnly: boolean;
                    linkCount: number;
                    viewCount: number;
                    sourceLink: {
                      id: string;
                      name: string | null;
                      linkType: string;
                    } | null;
                    datarooms: {
                      id: string;
                      name: string;
                    }[];
                  }
                | {
                    nodeId: string;
                    name: string;
                    parentId: string | null;
                    position: string;
                    indexNumber: number | null;
                    createdAt: string;
                    deletedAt: string | null;
                    owner: {
                      id: string;
                      name: string | null;
                      email: string;
                      image: string | null;
                    } | null;
                    uploadedByViewer: {
                      id: string;
                      email: string;
                    } | null;
                    tagIds: string[];
                    /** @constant */
                    kind: "section";
                  }
              )[];
              total: number;
              reachableTotal?: number;
              pageCount: number;
              servedPage: number;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  addDataroomDocuments: {
    parameters: {
      query?: never;
      header: {
        "Hvelv-Version"?: string;
        "Idempotency-Key": string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": {
          document_ids: string[];
          folder_id?: string | null;
          folderId?: string | null;
          parent_id?: string | null;
          parentId?: string | null;
        };
      };
    };
    responses: {
      /** @description Already present */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              added: number;
              data_room_id: string;
              document_ids: string[];
            };
          };
        };
      };
      /** @description Added */
      201: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              added: number;
              data_room_id: string;
              document_ids: string[];
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Request body failed validation; `details` lists every invalid field */
      422: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  getRoomDocumentCount: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Placed document count */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              count: number;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  getDataroomLinkPermissions: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
        linkId: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Permission grid for the link */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              folders: {
                id: string;
                name: string;
                parentId: string | null;
                canView: boolean;
                canDownload: boolean;
                hasPermission: boolean;
              }[];
              documents: {
                id: string;
                name: string;
                parentId: string | null;
                canView: boolean;
                canDownload: boolean;
                hasPermission: boolean;
                locationCount: number;
              }[];
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  createRoomNode: {
    parameters: {
      query?: never;
      header: {
        "Hvelv-Version"?: string;
        "Idempotency-Key": string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": {
          name?: string;
          parent_id?: string | null;
          parentId?: string | null;
          folder_id?: string | null;
          folderId?: string | null;
          before_node_id?: string | null;
          beforeNodeId?: string | null;
          after_node_id?: string | null;
          afterNodeId?: string | null;
          into_section_id?: string | null;
          intoSectionId?: string | null;
          /** @enum {string} */
          node_type?: "FOLDER" | "SECTION";
          /** @enum {string} */
          nodeType?: "FOLDER" | "SECTION";
        };
      };
    };
    responses: {
      /** @description Created node */
      201: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              name: string;
              parent_id: string | null;
              dataroom_id: string;
              node_type: string;
              created_at: string;
              updated_at: string;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Request body failed validation; `details` lists every invalid field */
      422: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  getRoomBreadcrumbs: {
    parameters: {
      query?: {
        folderId?: string;
        activeFilter?: "organization" | "deleted";
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Breadcrumbs */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            folders: {
              id: string | null;
              name: string;
            }[];
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  rebalanceRoomNodes: {
    parameters: {
      query?: never;
      header: {
        "Hvelv-Version"?: string;
        "Idempotency-Key": string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": {
          parent_id?: string | null;
          parentId?: string | null;
          parentFolderId?: string | null;
          active_node_id?: string;
          activeNodeId?: string;
          over_node_id?: string;
          overNodeId?: string;
        };
      };
    };
    responses: {
      /** @description Rebalanced */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              /** @constant */
              ok: true;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Request body failed validation; `details` lists every invalid field */
      422: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  getDataroomNodesTree: {
    parameters: {
      query?: {
        all?: "1";
        parentId?: string;
        activeFilter?: "organization" | "deleted";
        tagId?: string;
        excludeFolderIds?: string;
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Tree */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json":
            | {
                folders: {
                  id: string;
                  name: string;
                  parentId: string | null;
                  position: string | null;
                  createdAt?: string;
                  hasChildren: boolean;
                  documentsCount: number;
                }[];
              }
            | components["schemas"]["FolderTreeNode"][];
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  trashRoomNode: {
    parameters: {
      query?: never;
      header: {
        "Hvelv-Version"?: string;
        "Idempotency-Key": string;
      };
      path: {
        id: string;
        nodeId: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Trashed node */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              /** @constant */
              deleted: true;
              trashedFolderIds: string[];
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  updateRoomNode: {
    parameters: {
      query?: never;
      header: {
        "Hvelv-Version"?: string;
        "Idempotency-Key": string;
      };
      path: {
        id: string;
        nodeId: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": {
          name?: string;
          parent_id?: string | null;
          parentId?: string | null;
          folder_id?: string | null;
          folderId?: string | null;
        };
      };
    };
    responses: {
      /** @description Updated node */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              name: string;
              parent_id: string | null;
              dataroom_id: string;
              node_type: string;
              document_id?: string | null;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Request body failed validation; `details` lists every invalid field */
      422: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  restoreRoomNode: {
    parameters: {
      query?: never;
      header: {
        "Hvelv-Version"?: string;
        "Idempotency-Key": string;
      };
      path: {
        id: string;
        nodeId: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Restored node */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              name: string;
              parent_id: string | null;
              dataroom_id: string;
              node_type: string;
              document_id?: string | null;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  listDataroomQuestions: {
    parameters: {
      query?: {
        page?: number;
        perPage?: number;
        status?: ("OPEN" | "IN_PROGRESS" | "ANSWERED" | "CLOSED")[];
        priority?: ("LOW" | "NORMAL" | "HIGH" | "URGENT")[];
        assignedToId?: string[];
        isPublished?: string[];
        documentId?: string[];
        folderId?: string[];
        askedBy?: string;
        askedViewerId?: string;
        askedUserId?: string;
        sort?: string;
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Questions */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            questions: {
              id: string;
              question: string;
              /** @enum {string} */
              status: "OPEN" | "IN_PROGRESS" | "ANSWERED" | "CLOSED";
              /** @enum {string} */
              priority: "LOW" | "NORMAL" | "HIGH" | "URGENT";
              isPublished: boolean;
              createdAt: string;
              viewer: {
                id: string;
                email: string;
                verified?: boolean;
              } | null;
              user: {
                id: string;
                name: string | null;
                email: string;
              } | null;
              assignedTo: {
                id: string;
                name: string | null;
                email: string;
              } | null;
              _count: {
                answers: number;
              };
              draftAnswer: {
                id: string;
                answer: string;
              } | null;
              publishedAnswer: {
                id: string;
                answer: string;
              } | null;
            }[];
            total: number;
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  getDataroomQuestion: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
        questionId: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Question */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              question: string;
              /** @enum {string} */
              status: "OPEN" | "IN_PROGRESS" | "ANSWERED" | "CLOSED";
              /** @enum {string} */
              priority: "LOW" | "NORMAL" | "HIGH" | "URGENT";
              isPublished: boolean;
              createdAt: string;
              updatedAt: string;
              answeredAt: string | null;
              closedAt: string | null;
              viewer: {
                id: string;
                email: string;
              } | null;
              user: {
                id: string;
                name: string | null;
                email: string;
              } | null;
              assignedTo: {
                id: string;
                name: string | null;
                email: string;
              } | null;
              document: {
                id: string;
                name: string;
              } | null;
              folder: {
                id: string;
                name: string;
              } | null;
              answers: {
                id: string;
                answer: string;
                status: string;
                createdAt: string;
                publishedAt: string | null;
                user: {
                  id: string;
                  name: string | null;
                  email: string;
                } | null;
              }[];
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  listQuestionAnswers: {
    parameters: {
      query?: {
        page?: number;
        perPage?: number;
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
        questionId: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Answers */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            answers: {
              id: string;
              answer: string;
              /** @enum {string} */
              status: "DRAFT" | "PUBLISHED";
              createdAt: string;
              updatedAt: string;
              publishedAt: string | null;
              user: {
                id: string;
                name: string | null;
                email: string;
              };
            }[];
            total: number;
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  listDataroomTasks: {
    parameters: {
      query?: {
        page?: number;
        perPage?: number;
        view?: string;
        filter?:
          "open" | "overdue" | "complete" | "cancelled" | "archived" | "all";
        attention?: "needs_review" | "overdue_request";
        list?: "1";
        unsectioned?: "1";
        sectionId?: string;
        sort?: string;
        title?: string;
        statuses?: string;
        assignees?: string;
        startFrom?: string;
        startTo?: string;
        dueFrom?: string;
        dueTo?: string;
        actionTypes?: string;
        createdBy?: string;
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Tasks board */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json":
            | {
                data: {
                  boxCounts: {
                    open: number;
                    overdue: number;
                    complete: number;
                    cancelled: number;
                    archived: number;
                    all: number;
                  };
                  total: number;
                  sections: {
                    id: string;
                    name: string;
                    description: string | null;
                    orderIndex: number;
                    taskCount: number;
                  }[];
                  unSectionedTaskCount: number;
                  awaitingReview: number;
                  overdueRequests: number;
                };
              }
            | {
                data: {
                  items: {
                    id: string;
                    title: string;
                    /** @enum {string} */
                    status: "OPEN" | "IN_PROGRESS" | "COMPLETE" | "CANCELLED";
                    requestStatus:
                      | (
                          | "REQUESTED"
                          | "SUBMITTED"
                          | "UNDER_REVIEW"
                          | "APPROVED"
                          | "WAIVED"
                          | "CANCELLED"
                        )
                      | null;
                    startAt: string | null;
                    dueAt: string | null;
                    orderIndex: string;
                    sectionId: string | null;
                    assignees: {
                      userId: string | null;
                      name: string | null;
                      email: string;
                      image: string | null;
                    }[];
                    commentCount: number;
                    action:
                      | (
                          | {
                              /** @constant */
                              type: "LINK";
                              linkName: string;
                              linkUrl: string;
                            }
                          | {
                              /** @constant */
                              type: "FILE_DOWNLOAD";
                              documentId: string;
                              documentName: string;
                            }
                          | {
                              /** @constant */
                              type: "FILE_UPLOAD";
                              uploadNodeId: string | null;
                              uploadFolderName: string;
                            }
                        )
                      | null;
                  }[];
                  total: number;
                  pageCount: number;
                  servedPage: number;
                };
              };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  listDataroomTaskComments: {
    parameters: {
      query: {
        itemId: string;
        limit?: number;
        after?: string;
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Comments */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              comments: {
                id: string;
                body: string;
                createdAt: string;
                updatedAt: string;
                userId: string | null;
                user: {
                  id: string;
                  name: string | null;
                  email: string;
                  image: string | null;
                } | null;
              }[];
              nextCursor?: string | null;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  listDataroomSubtasks: {
    parameters: {
      query: {
        parentItemId: string;
        includeArchived?: "1";
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Subtasks */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              subtasks: {
                id: string;
                title: string;
                /** @enum {string} */
                status: "OPEN" | "IN_PROGRESS" | "COMPLETE" | "CANCELLED";
                orderIndex: string;
              }[];
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  listDataroomVisits: {
    parameters: {
      query?: {
        limit?: number;
        cursor?: string;
        starting_after?: string;
        ending_before?: string;
        before?: string;
        includeTotal?: "true" | "false";
        start?: string;
        end?: string;
        groupId?: string;
        linkId?: string;
        verifiedOnly?: "true" | "false";
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Visits + totals */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              viewId: string;
              viewerId: string | null;
              viewerName: string | null;
              viewerEmail: string | null;
              linkId: string | null;
              isEmailVerified: boolean;
              isInternal: boolean;
              /** @description Whether the viewer accepted the agreement via clickwrap; this is not a drawn or cryptographic signature. */
              isAgreementAccepted: boolean;
              documentsVisited: number;
              documentIds: string[];
              /** @description Completed document downloads attributed to this visit session. */
              downloads: number;
              uploadCount: number;
              firstVisited: string;
              lastVisited: string;
            }[];
            pagination: {
              /** @description Forward-direction cursor from the last served row: pass as `cursor`. Back pages always emit it so forward pagination can resume; null on the last forward page. */
              nextCursor: string | null;
              /**
               * @description Backward-direction cursor from the first served row: pass as `before`; null when there is no previous page.
               * @default null
               */
              prevCursor: string | null;
              hasMore: boolean;
              /**
               * @description `forward` follows the list's `order`; `back` walks against it.
               * @default forward
               * @enum {string}
               */
              direction: "forward" | "back";
            };
            /** @description Relay-style alias of the pagination cursors: `endCursor` mirrors `nextCursor`, `startCursor` mirrors `prevCursor` (both null when there is no page in that direction). Prefer `pagination.*`; `pageInfo` exists for Relay-compatible clients. */
            pageInfo: {
              hasNextPage: boolean;
              hasPreviousPage: boolean;
              startCursor: string | null;
              endCursor: string | null;
            };
            /** @description Present with `?includeTotal=true` when the list supplies a count. */
            totalCount?: number;
            totals: {
              /** @description Completed document downloads by viewers in the selected time period. */
              downloads: number;
              uploads: number;
              uniqueViewers: number;
              documentsVisited: number;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  listDataroomVisitDocuments: {
    parameters: {
      query?: {
        limit?: number;
        cursor?: string;
        starting_after?: string;
        ending_before?: string;
        before?: string;
        includeTotal?: "true" | "false";
        start?: string;
        end?: string;
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
        viewId: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Visit documents */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              /** @description Document view row id within the session (not the path session `viewId`). */
              viewId: string;
              documentId: string;
              documentName: string;
              documentType: string | null;
              documentContentType: string | null;
              versionNumber: number | null;
              /** @description Engagement duration in milliseconds. */
              viewDurationTotal: number;
              viewCompletionPercentage: number;
              viewedAt: string;
              downloadedAt: string | null;
              isDownloadOnly: boolean;
            }[];
            pagination: {
              /** @description Forward-direction cursor from the last served row: pass as `cursor`. Back pages always emit it so forward pagination can resume; null on the last forward page. */
              nextCursor: string | null;
              /**
               * @description Backward-direction cursor from the first served row: pass as `before`; null when there is no previous page.
               * @default null
               */
              prevCursor: string | null;
              hasMore: boolean;
              /**
               * @description `forward` follows the list's `order`; `back` walks against it.
               * @default forward
               * @enum {string}
               */
              direction: "forward" | "back";
            };
            /** @description Relay-style alias of the pagination cursors: `endCursor` mirrors `nextCursor`, `startCursor` mirrors `prevCursor` (both null when there is no page in that direction). Prefer `pagination.*`; `pageInfo` exists for Relay-compatible clients. */
            pageInfo: {
              hasNextPage: boolean;
              hasPreviousPage: boolean;
              startCursor: string | null;
              endCursor: string | null;
            };
            /** @description Present with `?includeTotal=true` when the list supplies a count. */
            totalCount?: number;
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  listDocuments: {
    parameters: {
      query?: {
        limit?: number;
        cursor?: string;
        starting_after?: string;
        ending_before?: string;
        before?: string;
        includeTotal?: "true" | "false";
        dataroomId?: string;
        isArchived?: "true" | "false";
        expand?: string;
        fields?: string;
        order?: "asc" | "desc";
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Documents */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              name: string;
              description: string | null;
              type: string | null;
              contentType: string | null;
              pageCount: number | null;
              fileSize: number | null;
              downloadOnly: boolean;
              isArchived: boolean;
              viewsCount: number;
              linksCount: number;
              createdAt: string;
              updatedAt: string;
              primaryVersion?: {
                id: string;
                versionNumber: number;
                versionName: string | null;
                type: string | null;
                contentType: string | null;
                originalFileName: string | null;
                fileSize: number | null;
                pageCount: number | null;
                isPrimary: boolean;
                processingStatus: string;
                processingError: string | null;
                createdAt: string;
                updatedAt: string;
              } | null;
            }[];
            pagination: {
              /** @description Forward-direction cursor from the last served row: pass as `cursor`. Back pages always emit it so forward pagination can resume; null on the last forward page. */
              nextCursor: string | null;
              /**
               * @description Backward-direction cursor from the first served row: pass as `before`; null when there is no previous page.
               * @default null
               */
              prevCursor: string | null;
              hasMore: boolean;
              /**
               * @description `forward` follows the list's `order`; `back` walks against it.
               * @default forward
               * @enum {string}
               */
              direction: "forward" | "back";
            };
            /** @description Relay-style alias of the pagination cursors: `endCursor` mirrors `nextCursor`, `startCursor` mirrors `prevCursor` (both null when there is no page in that direction). Prefer `pagination.*`; `pageInfo` exists for Relay-compatible clients. */
            pageInfo: {
              hasNextPage: boolean;
              hasPreviousPage: boolean;
              startCursor: string | null;
              endCursor: string | null;
            };
            /** @description Present with `?includeTotal=true` when the list supplies a count. */
            totalCount?: number;
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  createDocument: {
    parameters: {
      query?: never;
      header: {
        "Hvelv-Version"?: string;
        "Idempotency-Key": string;
      };
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": {
          /** @description From POST /uploads. */
          uploadId: string;
          /** @description Defaults to the uploaded file name. */
          name?: string;
          /** @description Library folder; omit or null for the root. */
          folderId?: string | null;
          tagIds?: string[];
        };
      };
    };
    responses: {
      /** @description Created document */
      201: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          Location: components["headers"]["Location"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              name: string;
              description: string | null;
              type: string | null;
              contentType: string | null;
              pageCount: number | null;
              fileSize: number | null;
              downloadOnly: boolean;
              isArchived: boolean;
              viewsCount: number;
              linksCount: number;
              createdAt: string;
              updatedAt: string;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Request body failed validation; `details` lists every invalid field */
      422: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  createDocumentsBulk: {
    parameters: {
      query?: never;
      header: {
        "Hvelv-Version"?: string;
        "Idempotency-Key": string;
      };
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": {
          documents: {
            clientFileId: string;
            name: string;
            key: string;
            contentType?: string | null;
            fileSize?: number | null;
            numPages?: number;
            sheetNames?: (string | null)[];
            relativePath?: string | null;
          }[];
          destinationFolderId?: string | null;
          organizationId?: string;
          dataRoomId?: string | null;
          isRoomRootUpload?: boolean;
          libraryVisible?: boolean;
          /** @enum {string} */
          space?: "library" | "personal";
          tagId?: string;
          folderMap?: {
            [key: string]: {
              libraryFolderId: string | null;
              roomFolderId: string | null;
              roomFolderName: string | null;
            };
          };
          intoSectionId?: string | null;
        };
      };
    };
    responses: {
      /** @description Created */
      201: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              created: {
                clientFileId: string;
                id: string;
                name: string;
                parentId: string | null;
              }[];
              failed: {
                clientFileId: string;
                name: string;
                error: string;
              }[];
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Request body failed validation; `details` lists every invalid field */
      422: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  listDocumentsByIds: {
    parameters: {
      query: {
        ids: string;
      };
      header?: {
        "Hvelv-Version"?: string;
        /** @description Optional. The `ETag` from an earlier GET; returns 304 with no body when the representation is unchanged. `*` matches any existing representation. */
        "If-None-Match"?: components["parameters"]["IfNoneMatch"];
      };
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Documents by id */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              documents: {
                id: string;
                name: string;
                contentType: string | null;
              }[];
            };
          };
        };
      };
      /** @description Not modified. The cached representation is still valid; the response has no body. */
      304: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          ETag: components["headers"]["ETag"];
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  getDocumentCount: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
      };
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Count */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              count: number;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  getDocument: {
    parameters: {
      query?: {
        expand?: string;
        fields?: string;
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Document */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              name: string;
              description: string | null;
              type: string | null;
              contentType: string | null;
              pageCount: number | null;
              fileSize: number | null;
              downloadOnly: boolean;
              isArchived: boolean;
              viewsCount: number;
              linksCount: number;
              createdAt: string;
              updatedAt: string;
              primaryVersion?: {
                id: string;
                versionNumber: number;
                versionName: string | null;
                type: string | null;
                contentType: string | null;
                originalFileName: string | null;
                fileSize: number | null;
                pageCount: number | null;
                isPrimary: boolean;
                processingStatus: string;
                processingError: string | null;
                createdAt: string;
                updatedAt: string;
              } | null;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  deleteDocument: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
        "Idempotency-Key"?: string;
        "If-Match"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Archived */
      204: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Document is an agreement; archive it from Agreements first */
      409: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description `If-Match` no longer matches; GET and retry */
      412: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  updateDocument: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
        "Idempotency-Key"?: string;
        "If-Match"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": {
          name?: string;
          download_only?: boolean;
          folder_id?: string | null;
          folderId?: string | null;
          parent_id?: string | null;
          parentId?: string | null;
          tag_ids?: string[];
        };
      };
    };
    responses: {
      /** @description Document */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              name: string;
              description: string | null;
              type: string | null;
              contentType: string | null;
              pageCount: number | null;
              fileSize: number | null;
              downloadOnly: boolean;
              isArchived: boolean;
              viewsCount: number;
              linksCount: number;
              createdAt: string;
              updatedAt: string;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description `If-Match` no longer matches; GET and retry */
      412: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Request body failed validation; `details` lists every invalid field */
      422: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  listDocumentAcceptances: {
    parameters: {
      query?: {
        page?: number;
        perPage?: number;
        cursor?: string;
        starting_after?: string;
        before?: string;
        ending_before?: string;
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Acceptances */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              acceptances: {
                id: string;
                viewerName: string | null;
                viewerEmail: string | null;
                acceptedAt: string;
                linkId: string | null;
                linkName: string | null;
                viewId: string;
                dataRoomId: string | null;
                dataRoomName: string | null;
                agreementDocumentId: string;
                agreementDocumentName: string | null;
                documentVersionId: string;
                versionNumber: number;
              }[];
              total: number;
              pageCount: number;
              servedPage: number;
              nextCursor?: string | null;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  getDocumentEngagedViewers: {
    parameters: {
      query: {
        dataroomId?: string;
        groupId?: string;
        linkId?: string;
        timezone?: string;
        since?: string;
        until?: string;
        versionNumbers: string;
        excludeInternal?: "0" | "1" | "true" | "false";
        granularity?: "day" | "week" | "month";
        bucketSize?: number;
        search?: string;
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Engaged viewers */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              viewers: {
                viewerId: string | null;
                viewerName: string | null;
                viewerEmail: string | null;
                isInternal: boolean;
                isEmailVerified: boolean;
                views: number;
                avgViewedPercent: number;
                timeSpentSeconds: number;
                lastViewed: string;
                lastDownloaded: string | null;
              }[];
              total: number;
              truncated?: boolean;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  listDocumentViewerViewIds: {
    parameters: {
      query?: {
        dataroomId?: string;
        groupId?: string;
        linkId?: string;
        timezone?: string;
        since?: string;
        until?: string;
        versionNumbers?: string;
        excludeInternal?: "0" | "1" | "true" | "false";
        granularity?: "day" | "week" | "month";
        bucketSize?: number;
        search?: string;
        viewerEmails?: string[];
        daVo?: "0" | "1";
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description View ids */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              viewIds: string[];
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  listDocumentAnalyticsViewers: {
    parameters: {
      query?: {
        dataroomId?: string;
        groupId?: string;
        linkId?: string;
        timezone?: string;
        since?: string;
        until?: string;
        versionNumbers?: string;
        excludeInternal?: "0" | "1" | "true" | "false";
        granularity?: "day" | "week" | "month";
        bucketSize?: number;
        search?: string;
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Viewer options */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              viewers: {
                value: string;
                label: string;
                visitCount: number;
              }[];
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  getDocumentDetail: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Document detail */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              nodeId?: string | null;
              name: string;
              description: string | null;
              type: string | null;
              contentType: string | null;
              createdAt: string;
              pageCount: number | null;
              fileSize: number | null;
              downloadOnly: boolean;
              /** @enum {string} */
              viewOrientation: "HORIZONTAL" | "VERTICAL";
              metadata: unknown;
              isAgreement: boolean;
              isArchived: boolean;
              rowVersion: number;
              agreementLinksCount: number;
              libraryVisible: boolean;
              parentId: string | null;
              tagIds: string[];
              datarooms: {
                id: string;
                name: string;
              }[];
              versions?: {
                id: string;
                versionNumber: number;
              }[];
              processing?: {
                versionId: string | null;
                shouldShow: boolean;
                failed: boolean;
                failedTerminal: boolean;
              };
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  getDocumentLinkClicks: {
    parameters: {
      query?: {
        dataroomId?: string;
        groupId?: string;
        linkId?: string;
        timezone?: string;
        since?: string;
        until?: string;
        versionNumbers?: string;
        excludeInternal?: "0" | "1" | "true" | "false";
        granularity?: "day" | "week" | "month";
        bucketSize?: number;
        search?: string;
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Link click metrics */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              totalClicks: number;
              uniqueVisitors: number;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  getDocumentPages: {
    parameters: {
      query?: {
        offset?: number;
        limit?: number;
        fields?:
          "full" | "pagesMeta" | "pagesOnly" | "pages_meta" | "pages_only";
        versionNumber?: number;
        includePageMetadata?: boolean;
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Pages */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data:
              | {
                  documentId: string;
                  documentVersionId: string | null;
                  processingStatus: string | null;
                  processingError: string | null;
                  hasPages: boolean;
                  pageCount: number | null;
                  pages: {
                    pageNumber: number;
                    url: string | null;
                    metadata: unknown;
                  }[];
                  offset: number;
                  limit: number;
                  hasMore: boolean;
                }
              | {
                  pageCount: number | null;
                  hasPages: boolean;
                  hasMore: boolean;
                  pages: {
                    pageNumber: number;
                    url: string | null;
                    metadata: unknown;
                  }[];
                }
              | {
                  pages: {
                    pageNumber: number;
                    url: string | null;
                    metadata: unknown;
                  }[];
                };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  getDocumentPermissions: {
    parameters: {
      query?: {
        dataroomId?: string;
        permLinksPage?: number;
        permLinksPerPage?: number;
        permGroupsPage?: number;
        permGroupsPerPage?: number;
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Permission matrix */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              datarooms: {
                id: string;
                name: string;
              }[];
              selectedDataroomId: string | null;
              dataroom: {
                id: string;
                name: string;
              } | null;
              links: {
                id: string;
                name: string | null;
                /** @enum {string} */
                audienceType: "GENERAL" | "GROUP" | "TEAM";
                groupId: string | null;
                groupName: string | null;
                isGranularLink: boolean;
                pendingReview: boolean;
                permission: {
                  canView: boolean;
                  canDownload: boolean;
                  hasRow: boolean;
                };
                effective: {
                  canView: boolean;
                  canDownload: boolean;
                  /** @enum {string} */
                  source:
                    | "link_permission"
                    | "group_permission"
                    | "link_allow_download"
                    | "default"
                    | "download_only";
                };
              }[];
              groups: {
                id: string;
                name: string;
                linkCount: number;
                stored: {
                  canView: boolean;
                  canDownload: boolean;
                  hasRow: boolean;
                };
              }[];
              review: {
                /** @enum {string} */
                state: "NEW" | "UPDATED";
                taskSubmission: boolean;
              } | null;
              linksPagination: {
                page: number;
                perPage: number;
                total: number;
                pageCount: number;
              };
              groupsPagination: {
                page: number;
                perPage: number;
                total: number;
                pageCount: number;
              };
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  getDocumentPreview: {
    parameters: {
      query?: {
        trashed?: "0" | "1";
        dataroomId?: string;
      };
      header?: {
        Range?: string;
        "If-Range"?: string;
        "Hvelv-Version"?: string;
        /** @description Optional. The `ETag` from an earlier GET; returns 304 with no body when the representation is unchanged. `*` matches any existing representation. */
        "If-None-Match"?: components["parameters"]["IfNoneMatch"];
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Preview stream */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "*/*": unknown;
        };
      };
      /** @description Partial preview stream */
      206: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "*/*": unknown;
        };
      };
      /** @description Not modified. The cached representation is still valid; the response has no body. */
      304: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          ETag: components["headers"]["ETag"];
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  restoreDocument: {
    parameters: {
      query?: never;
      header: {
        "Hvelv-Version"?: string;
        "Idempotency-Key": string;
        "If-Match"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Restored document */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              name: string;
              description: string | null;
              type: string | null;
              contentType: string | null;
              pageCount: number | null;
              fileSize: number | null;
              downloadOnly: boolean;
              isArchived: boolean;
              viewsCount: number;
              linksCount: number;
              createdAt: string;
              updatedAt: string;
              primaryVersion?: {
                id: string;
                versionNumber: number;
                versionName: string | null;
                type: string | null;
                contentType: string | null;
                originalFileName: string | null;
                fileSize: number | null;
                pageCount: number | null;
                isPrimary: boolean;
                processingStatus: string;
                processingError: string | null;
                createdAt: string;
                updatedAt: string;
              } | null;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found or not in trash */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Original folder deleted (name collisions auto-resolve on restore) */
      409: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description `If-Match` no longer matches; GET and retry */
      412: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  getDocumentVersionAnalytics: {
    parameters: {
      query?: {
        dataroomId?: string;
        groupId?: string;
        linkId?: string;
        timezone?: string;
        since?: string;
        until?: string;
        versionNumbers?: string;
        excludeInternal?: "0" | "1" | "true" | "false";
        granularity?: "day" | "week" | "month";
        bucketSize?: number;
        search?: string;
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
        versionNumber: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Version analytics */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              coreMetrics: {
                totalViews: number;
                avgCompletionPercentage: number;
                avgDurationMinutes: number;
                avgDurationSeconds?: number;
                totalViewTimeSeconds: number;
                aggregatedVersions?: number[];
                bouncedViews?: number;
                engagementRate?: number;
              };
              pageDuration: {
                pageNumber: string;
                versionNumber: number;
                sumDuration: number;
                viewCount: number;
              }[];
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  getVersionAveragePageDuration: {
    parameters: {
      query?: {
        dataroomId?: string;
        groupId?: string;
        linkId?: string;
        timezone?: string;
        since?: string;
        until?: string;
        versionNumbers?: string;
        excludeInternal?: "0" | "1" | "true" | "false";
        granularity?: "day" | "week" | "month";
        bucketSize?: number;
        search?: string;
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
        versionNumber: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Average page duration */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              pageNumber: string;
              versionNumber: number;
              sumDuration: number;
              viewCount: number;
            }[];
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  getVersionBreakdown: {
    parameters: {
      query?: {
        dataroomId?: string;
        groupId?: string;
        linkId?: string;
        timezone?: string;
        since?: string;
        until?: string;
        versionNumbers?: string;
        excludeInternal?: "0" | "1" | "true" | "false";
        granularity?: "day" | "week" | "month";
        bucketSize?: number;
        search?: string;
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
        versionNumber: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Device breakdown */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              total: number;
              devices: {
                key: string;
                label: string;
                count: number;
                pct: number;
              }[];
              operatingSystems: {
                key: string;
                label: string;
                count: number;
                pct: number;
              }[];
              browsers: {
                key: string;
                label: string;
                count: number;
                pct: number;
              }[];
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  getVersionCoreMetrics: {
    parameters: {
      query?: {
        dataroomId?: string;
        groupId?: string;
        linkId?: string;
        timezone?: string;
        since?: string;
        until?: string;
        versionNumbers?: string;
        excludeInternal?: "0" | "1" | "true" | "false";
        granularity?: "day" | "week" | "month";
        bucketSize?: number;
        search?: string;
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
        versionNumber: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Core metrics */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              totalViews: number;
              avgCompletionPercentage: number;
              avgDurationMinutes: number;
              avgDurationSeconds?: number;
              totalViewTimeSeconds: number;
              aggregatedVersions?: number[];
              bouncedViews?: number;
              engagementRate?: number;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  getDocumentDownloadsOverTime: {
    parameters: {
      query?: {
        dataroomId?: string;
        groupId?: string;
        linkId?: string;
        timezone?: string;
        since?: string;
        until?: string;
        versionNumbers?: string;
        excludeInternal?: "0" | "1" | "true" | "false";
        granularity?: "day" | "week" | "month";
        bucketSize?: number;
        search?: string;
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
        versionNumber: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Downloads over time */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              series: {
                bucket: string;
                downloads: number;
                downloadActions: number;
              }[];
              /** @enum {string} */
              granularity: "day" | "week" | "month";
              totalDownloads: number;
              totalActions: number;
              truncated?: boolean;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  getVersionPlaybackDropoff: {
    parameters: {
      query?: {
        dataroomId?: string;
        groupId?: string;
        linkId?: string;
        timezone?: string;
        since?: string;
        until?: string;
        versionNumbers?: string;
        excludeInternal?: "0" | "1" | "true" | "false";
        granularity?: "day" | "week" | "month";
        bucketSize?: number;
        search?: string;
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
        versionNumber: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Playback dropoff */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              startTime: number;
              versionNumber: number;
              uniqueViews: number;
              totalViews: number;
              bucketSize?: number;
            }[];
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  getDocumentViewsOverTime: {
    parameters: {
      query?: {
        dataroomId?: string;
        groupId?: string;
        linkId?: string;
        timezone?: string;
        since?: string;
        until?: string;
        versionNumbers?: string;
        excludeInternal?: "0" | "1" | "true" | "false";
        granularity?: "day" | "week" | "month";
        bucketSize?: number;
        search?: string;
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
        versionNumber: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Views over time */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              series: {
                bucket: string;
                views: number;
                visitors: number;
                newVisitors: number;
                returningVisitors: number;
              }[];
              /** @enum {string} */
              granularity: "day" | "week" | "month";
              totalViews: number;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  listDocumentVersions: {
    parameters: {
      query?: {
        page?: number;
        perPage?: number;
        sort?: string;
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Versions page */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              versions: {
                id: string;
                versionNumber: number;
                versionName: string | null;
                type: string | null;
                contentType: string | null;
                originalFileName: string | null;
                fileSize: number | null;
                pageCount: number | null;
                isPrimary: boolean;
                processingStatus: string;
                processingError: string | null;
                createdAt: string;
                updatedAt: string;
              }[];
              total: number;
              page: number;
              perPage: number;
              pageCount: number;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  addDocumentVersion: {
    parameters: {
      query?: never;
      header: {
        "Hvelv-Version"?: string;
        "Idempotency-Key": string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": {
          /** @description From POST /uploads. */
          uploadId: string;
          versionName?: string;
        };
      };
    };
    responses: {
      /** @description Created version */
      201: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          Location: components["headers"]["Location"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              versionNumber: number;
              versionName: string | null;
              type: string | null;
              contentType: string | null;
              originalFileName: string | null;
              fileSize: number | null;
              pageCount: number | null;
              isPrimary: boolean;
              processingStatus: string;
              processingError: string | null;
              createdAt: string;
              updatedAt: string;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Request body failed validation; `details` lists every invalid field */
      422: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  getDocumentVersion: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
        versionId: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Document version */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              versionNumber: number;
              versionName: string | null;
              type: string | null;
              contentType: string | null;
              originalFileName: string | null;
              fileSize: number | null;
              pageCount: number | null;
              isPrimary: boolean;
              processingStatus: string;
              processingError: string | null;
              createdAt: string;
              updatedAt: string;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  restoreDocumentVersion: {
    parameters: {
      query?: never;
      header: {
        "Hvelv-Version"?: string;
        "Idempotency-Key": string;
        "If-Match": string;
      };
      path: {
        id: string;
        versionId: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Version restore result */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              operationId: string | null;
              previousVersionId: string;
              previousVersionNumber: number;
              targetVersionId: string;
              targetVersionNumber: number;
              noOp: boolean;
              affectedRoomIds: string[];
              document: {
                id: string;
                name: string;
              };
            };
          };
        };
      };
      /** @description Missing If-Match */
      400: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Plan gate: Business or higher required */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Version is not restorable */
      409: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description `If-Match` no longer matches; GET and retry */
      412: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Idempotency key reused with a different body or on a secret-bearing response */
      422: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  listDocumentVisitRooms: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Visit rooms */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              rooms: {
                id: string;
                name: string;
              }[];
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  listDocumentVisits: {
    parameters: {
      query?: {
        limit?: number;
        cursor?: string;
        starting_after?: string;
        ending_before?: string;
        before?: string;
        includeTotal?: "true" | "false";
        since?: string;
        until?: string;
        verifiedOnly?: "true" | "false";
        viewer?: string;
        downloadedOnly?: "true" | "false";
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Document visits */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              viewId: string;
              linkId: string | null;
              documentId: string;
              viewerId: string | null;
              viewerName: string | null;
              viewerEmail: string | null;
              isEmailVerified: boolean;
              isInternal: boolean;
              /** @description Whether the viewer accepted the agreement via clickwrap; this is not a drawn or cryptographic signature. */
              isAgreementAccepted: boolean;
              viewedAt: string;
              /** @description Engagement duration in milliseconds. */
              viewDurationTotal: number;
              viewCompletionPercentage: number;
              versionNumber: number | null;
              downloadedAt: string | null;
              isDownloadOnly: boolean;
              dataRoomId: string | null;
            }[];
            pagination: {
              /** @description Forward-direction cursor from the last served row: pass as `cursor`. Back pages always emit it so forward pagination can resume; null on the last forward page. */
              nextCursor: string | null;
              /**
               * @description Backward-direction cursor from the first served row: pass as `before`; null when there is no previous page.
               * @default null
               */
              prevCursor: string | null;
              hasMore: boolean;
              /**
               * @description `forward` follows the list's `order`; `back` walks against it.
               * @default forward
               * @enum {string}
               */
              direction: "forward" | "back";
            };
            /** @description Relay-style alias of the pagination cursors: `endCursor` mirrors `nextCursor`, `startCursor` mirrors `prevCursor` (both null when there is no page in that direction). Prefer `pagination.*`; `pageInfo` exists for Relay-compatible clients. */
            pageInfo: {
              hasNextPage: boolean;
              hasPreviousPage: boolean;
              startCursor: string | null;
              endCursor: string | null;
            };
            /** @description Present with `?includeTotal=true` when the list supplies a count. */
            totalCount?: number;
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  listDomains: {
    parameters: {
      query?: {
        search?: string;
        verified?: string;
        archived?: string;
        order?: string;
        limit?: number;
        cursor?: string;
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Domains */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              slug: string;
              verified: boolean;
              expiredUrl: string | null;
              notFoundUrl: string | null;
              primary: boolean;
              archived: boolean;
              lastChecked: string;
              organizationId: string;
              createdAt: string;
              updatedAt: string;
              txtToken: string;
              _count: {
                links: number;
              };
            }[];
            pagination: {
              /** @description Forward-direction cursor from the last served row: pass as `cursor`. Back pages always emit it so forward pagination can resume; null on the last forward page. */
              nextCursor: string | null;
              /**
               * @description Backward-direction cursor from the first served row: pass as `before`; null when there is no previous page.
               * @default null
               */
              prevCursor: string | null;
              hasMore: boolean;
              /**
               * @description `forward` follows the list's `order`; `back` walks against it.
               * @default forward
               * @enum {string}
               */
              direction: "forward" | "back";
            };
            /** @description Relay-style alias of the pagination cursors: `endCursor` mirrors `nextCursor`, `startCursor` mirrors `prevCursor` (both null when there is no page in that direction). Prefer `pagination.*`; `pageInfo` exists for Relay-compatible clients. */
            pageInfo: {
              hasNextPage: boolean;
              hasPreviousPage: boolean;
              startCursor: string | null;
              endCursor: string | null;
            };
            /** @description Present with `?includeTotal=true` when the list supplies a count. */
            totalCount?: number;
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  createDomain: {
    parameters: {
      query?: never;
      header: {
        "Hvelv-Version"?: string;
        "Idempotency-Key": string;
      };
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": {
          /** @description Domain name, e.g. docs.example.com */
          slug: string;
          expiredUrl?: string | null;
          notFoundUrl?: string | null;
        };
      };
    };
    responses: {
      /** @description Created domain */
      201: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              slug: string;
              verified: boolean;
              expiredUrl: string | null;
              notFoundUrl: string | null;
              primary: boolean;
              archived: boolean;
              lastChecked: string;
              organizationId: string;
              createdAt: string;
              updatedAt: string;
              txtToken: string;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Domain already in use */
      409: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Domain conflict or invalid */
      422: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  resolveDomainConnect: {
    parameters: {
      query: {
        state: string;
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Connected domain */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              domainSlug: string;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  startDomainConnect: {
    parameters: {
      query?: never;
      header: {
        "Hvelv-Version"?: string;
        "Idempotency-Key": string;
      };
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": {
          /** @description Domain name, e.g. docs.example.com */
          slug: string;
          expiredUrl?: string | null;
          notFoundUrl?: string | null;
        };
      };
    };
    responses: {
      /** @description Apply URL */
      201: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              applyUrl: string;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Request body failed validation; `details` lists every invalid field */
      422: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  getDomain: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        domain: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Domain */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              slug: string;
              verified: boolean;
              expiredUrl: string | null;
              notFoundUrl: string | null;
              primary: boolean;
              archived: boolean;
              lastChecked: string;
              organizationId: string;
              createdAt: string;
              updatedAt: string;
              txtToken: string;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  deleteDomain: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
        "Idempotency-Key"?: string;
      };
      path: {
        domain: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Archived domain slug */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              slug: string;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  updateDomain: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
        "Idempotency-Key"?: string;
      };
      path: {
        domain: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": {
          slug?: string;
          expiredUrl?: string | null;
          notFoundUrl?: string | null;
          primary?: boolean;
          archived?: boolean;
        };
      };
    };
    responses: {
      /** @description Domain */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              slug: string;
              verified: boolean;
              expiredUrl: string | null;
              notFoundUrl: string | null;
              primary: boolean;
              archived: boolean;
              lastChecked: string;
              organizationId: string;
              createdAt: string;
              updatedAt: string;
              txtToken: string;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Domain already in use */
      409: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Request body failed validation; `details` lists every invalid field */
      422: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  setPrimaryDomain: {
    parameters: {
      query?: never;
      header: {
        "Hvelv-Version"?: string;
        "Idempotency-Key": string;
      };
      path: {
        domain: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Domain */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              slug: string;
              verified: boolean;
              expiredUrl: string | null;
              notFoundUrl: string | null;
              primary: boolean;
              archived: boolean;
              lastChecked: string;
              organizationId: string;
              createdAt: string;
              updatedAt: string;
              txtToken: string;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  validateDomain: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        domain: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Availability */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              /** @enum {string} */
              status: "available" | "invalid" | "conflict" | "has site";
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  getDomainVerification: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        domain: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Verification status */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              /** @enum {string} */
              status:
                | "Valid Configuration"
                | "Pending Verification"
                | "Invalid Configuration"
                | "Domain Not Found"
                | "Conflicting DNS Records"
                | "Unknown Error";
              response: {
                apexName?: string | null;
                configJson?: unknown | null;
                domainJson?: unknown | null;
              };
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  verifyDomain: {
    parameters: {
      query?: never;
      header: {
        "Hvelv-Version"?: string;
        "Idempotency-Key": string;
      };
      path: {
        domain: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Verification status */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              /** @enum {string} */
              status:
                | "Valid Configuration"
                | "Pending Verification"
                | "Invalid Configuration"
                | "Domain Not Found"
                | "Conflicting DNS Records"
                | "Unknown Error";
              response: {
                apexName?: string | null;
                configJson?: unknown | null;
                domainJson?: unknown | null;
              };
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  getErrorCatalogue: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
      };
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Error catalogue */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              baseUri: string;
              entries: {
                code: string;
                type: string;
                title: string;
                httpStatus: number;
                description: string;
                retryable: boolean;
              }[];
              note: string;
            };
          };
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  listFolders: {
    parameters: {
      query?: {
        limit?: number;
        cursor?: string;
        starting_after?: string;
        ending_before?: string;
        before?: string;
        includeTotal?: "true" | "false";
        dataroomId?: string;
        parentId?: string;
        expand?: string;
        fields?: string;
        order?: "asc" | "desc";
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Folders */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              name: string;
              parentId: string | null;
              dataroomId: string | null;
              /** @enum {string} */
              space: "LIBRARY" | "PERSONAL" | "DATAROOM";
              createdAt: string;
              updatedAt: string;
            }[];
            pagination: {
              /** @description Forward-direction cursor from the last served row: pass as `cursor`. Back pages always emit it so forward pagination can resume; null on the last forward page. */
              nextCursor: string | null;
              /**
               * @description Backward-direction cursor from the first served row: pass as `before`; null when there is no previous page.
               * @default null
               */
              prevCursor: string | null;
              hasMore: boolean;
              /**
               * @description `forward` follows the list's `order`; `back` walks against it.
               * @default forward
               * @enum {string}
               */
              direction: "forward" | "back";
            };
            /** @description Relay-style alias of the pagination cursors: `endCursor` mirrors `nextCursor`, `startCursor` mirrors `prevCursor` (both null when there is no page in that direction). Prefer `pagination.*`; `pageInfo` exists for Relay-compatible clients. */
            pageInfo: {
              hasNextPage: boolean;
              hasPreviousPage: boolean;
              startCursor: string | null;
              endCursor: string | null;
            };
            /** @description Present with `?includeTotal=true` when the list supplies a count. */
            totalCount?: number;
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  createFolder: {
    parameters: {
      query?: never;
      header: {
        "Hvelv-Version"?: string;
        "Idempotency-Key": string;
      };
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": {
          /** @description Folder name. */
          name: string;
          /** @description Parent folder id, or null for top-level. */
          parentId?: string | null;
          /** @description Create inside a dataroom. Omit or null for library. */
          dataroomId?: string | null;
          /** @description Insert before this sibling node (dataroom folders). */
          beforeNodeId?: string;
          /** @description Insert after this sibling node (dataroom folders). */
          afterNodeId?: string;
          /** @description Create inside this section (dataroom folders). */
          intoSectionId?: string;
        };
      };
    };
    responses: {
      /** @description Created folder */
      201: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          Location: components["headers"]["Location"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              name: string;
              parentId: string | null;
              dataroomId: string | null;
              /** @enum {string} */
              space: "LIBRARY" | "PERSONAL" | "DATAROOM";
              createdAt: string;
              updatedAt: string;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Request body failed validation; `details` lists every invalid field */
      422: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  getFolderTree: {
    parameters: {
      query?: {
        all?: "1";
        parentId?: string;
        space?: "personal" | "library";
        activeFilter?: "organization" | "deleted";
        tagId?: string;
        excludeFolderIds?: string;
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Tree */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data:
              | {
                  folders: {
                    id: string;
                    name: string;
                    parentId: string | null;
                    position: string | null;
                    createdAt?: string;
                    hasChildren: boolean;
                    documentsCount: number;
                  }[];
                }
              | components["schemas"]["FolderTreeNode"][];
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  getFolder: {
    parameters: {
      query?: {
        expand?: string;
        fields?: string;
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Folder */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              name: string;
              parentId: string | null;
              dataroomId: string | null;
              /** @enum {string} */
              space: "LIBRARY" | "PERSONAL" | "DATAROOM";
              createdAt: string;
              updatedAt: string;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  deleteFolder: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
        "Idempotency-Key"?: string;
        "If-Match"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Deleted */
      204: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description `If-Match` no longer matches; GET and retry */
      412: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  updateFolder: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
        "Idempotency-Key"?: string;
        "If-Match"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": {
          name?: string;
          parentId?: string | null;
        };
      };
    };
    responses: {
      /** @description Folder */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              name: string;
              parentId: string | null;
              dataroomId: string | null;
              /** @enum {string} */
              space: "LIBRARY" | "PERSONAL" | "DATAROOM";
              createdAt: string;
              updatedAt: string;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description `If-Match` no longer matches; GET and retry */
      412: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Request body failed validation; `details` lists every invalid field */
      422: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  restoreFolder: {
    parameters: {
      query?: never;
      header: {
        "Hvelv-Version"?: string;
        "Idempotency-Key": string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Folder */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              name: string;
              parentId: string | null;
              dataroomId: string | null;
              /** @enum {string} */
              space: "LIBRARY" | "PERSONAL" | "DATAROOM";
              createdAt: string;
              updatedAt: string;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  listGroups: {
    parameters: {
      query?: {
        limit?: number;
        cursor?: string;
        starting_after?: string;
        ending_before?: string;
        before?: string;
        includeTotal?: "true" | "false";
        dataroomId?: string;
        isArchived?: "true" | "false";
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Groups */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              name: string;
              description: string | null;
              dataroomId: string | null;
              allowForEveryone: boolean;
              archivedAt: string | null;
              memberCount: number;
              linkCount: number;
              createdAt: string;
              updatedAt: string;
            }[];
            pagination: {
              /** @description Forward-direction cursor from the last served row: pass as `cursor`. Back pages always emit it so forward pagination can resume; null on the last forward page. */
              nextCursor: string | null;
              /**
               * @description Backward-direction cursor from the first served row: pass as `before`; null when there is no previous page.
               * @default null
               */
              prevCursor: string | null;
              hasMore: boolean;
              /**
               * @description `forward` follows the list's `order`; `back` walks against it.
               * @default forward
               * @enum {string}
               */
              direction: "forward" | "back";
            };
            /** @description Relay-style alias of the pagination cursors: `endCursor` mirrors `nextCursor`, `startCursor` mirrors `prevCursor` (both null when there is no page in that direction). Prefer `pagination.*`; `pageInfo` exists for Relay-compatible clients. */
            pageInfo: {
              hasNextPage: boolean;
              hasPreviousPage: boolean;
              startCursor: string | null;
              endCursor: string | null;
            };
            /** @description Present with `?includeTotal=true` when the list supplies a count. */
            totalCount?: number;
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  createGroup: {
    parameters: {
      query?: never;
      header: {
        "Hvelv-Version"?: string;
        "Idempotency-Key": string;
      };
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": {
          /** @description Group display name. */
          name: string;
          /** @description Optional description. */
          description?: string | null;
          /** @description Owning dataroom, or null for org-level. */
          dataroomId?: string | null;
          /** @description Allow everyone in the room. */
          allowForEveryone?: boolean;
        };
      };
    };
    responses: {
      /** @description Created group */
      201: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          Location: components["headers"]["Location"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              name: string;
              description: string | null;
              dataroomId: string | null;
              allowForEveryone: boolean;
              archivedAt: string | null;
              memberCount: number;
              linkCount: number;
              createdAt: string;
              updatedAt: string;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Request body failed validation; `details` lists every invalid field */
      422: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  getGroup: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Group */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              name: string;
              description: string | null;
              dataroomId: string | null;
              allowForEveryone: boolean;
              archivedAt: string | null;
              memberCount: number;
              linkCount: number;
              createdAt: string;
              updatedAt: string;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  deleteGroup: {
    parameters: {
      query?: {
        permanent?: "true" | "false";
      };
      header?: {
        "Hvelv-Version"?: string;
        "Idempotency-Key"?: string;
        "If-Match"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Archived or permanently deleted */
      204: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Group must be archived before permanent delete */
      409: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description `If-Match` no longer matches; GET and retry */
      412: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  updateGroup: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
        "Idempotency-Key"?: string;
        "If-Match"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": {
          name?: string;
          description?: string | null;
          allowForEveryone?: boolean;
          allowList?: string[];
          isArchived?: boolean;
        };
      };
    };
    responses: {
      /** @description Group */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              name: string;
              description: string | null;
              dataroomId: string | null;
              allowForEveryone: boolean;
              archivedAt: string | null;
              memberCount: number;
              linkCount: number;
              createdAt: string;
              updatedAt: string;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description `If-Match` no longer matches; GET and retry */
      412: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Request body failed validation; `details` lists every invalid field */
      422: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  getGroupDetail: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Group detail */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              name: string;
              description: string | null;
              dataRoomId: string | null;
              organizationId: string;
              allowForEveryone: boolean;
              enableAllowList: boolean;
              allowList: string[] | null;
              archivedAt: string | null;
              createdAt: string;
              updatedAt: string;
              rowVersion: number;
              tagIds: string[];
              _count: {
                memberships: number;
                links: number;
                permissions: number;
              };
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  listGroupMembers: {
    parameters: {
      query?: {
        limit?: number;
        cursor?: string;
        starting_after?: string;
        ending_before?: string;
        before?: string;
        includeTotal?: "true" | "false";
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Group members */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              email: string;
              verified: boolean;
              /** @description When the viewer was first seen. */
              createdAt: string;
              /** @description When the viewer joined this group. */
              addedAt: string;
            }[];
            pagination: {
              /** @description Forward-direction cursor from the last served row: pass as `cursor`. Back pages always emit it so forward pagination can resume; null on the last forward page. */
              nextCursor: string | null;
              /**
               * @description Backward-direction cursor from the first served row: pass as `before`; null when there is no previous page.
               * @default null
               */
              prevCursor: string | null;
              hasMore: boolean;
              /**
               * @description `forward` follows the list's `order`; `back` walks against it.
               * @default forward
               * @enum {string}
               */
              direction: "forward" | "back";
            };
            /** @description Relay-style alias of the pagination cursors: `endCursor` mirrors `nextCursor`, `startCursor` mirrors `prevCursor` (both null when there is no page in that direction). Prefer `pagination.*`; `pageInfo` exists for Relay-compatible clients. */
            pageInfo: {
              hasNextPage: boolean;
              hasPreviousPage: boolean;
              startCursor: string | null;
              endCursor: string | null;
            };
            /** @description Present with `?includeTotal=true` when the list supplies a count. */
            totalCount?: number;
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  addGroupMember: {
    parameters: {
      query?: never;
      header: {
        "Hvelv-Version"?: string;
        "Idempotency-Key": string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": {
          /** @description Viewer id to add. */
          viewerId?: string;
          /**
           * Format: email
           * @description Viewer email to add.
           */
          email?: string;
        };
      };
    };
    responses: {
      /** @description Added member */
      201: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              email: string;
              verified: boolean;
              /** @description When the viewer was first seen. */
              createdAt: string;
              /** @description When the viewer joined this group. */
              addedAt: string;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Request body failed validation; `details` lists every invalid field */
      422: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  removeGroupMember: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
        "Idempotency-Key"?: string;
      };
      path: {
        id: string;
        viewerId: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Removed */
      204: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Membership not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  getGroupPermissions: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Group permissions */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              folders: {
                id: string;
                name: string;
                parentId: string | null;
                canView: boolean;
                canDownload: boolean;
                hasPermission: boolean;
              }[];
              documents: {
                id: string;
                name: string;
                parentId: string | null;
                canView: boolean;
                canDownload: boolean;
                hasPermission: boolean;
                locationCount: number;
              }[];
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  updateGroupPermissions: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
        "Idempotency-Key"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": {
          permissions: {
            documentId?: string;
            folderId?: string;
            canView: boolean;
            canDownload: boolean;
          }[];
        };
      };
    };
    responses: {
      /** @description Updated */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              updated: number;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Missing sharing permission */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Request body failed validation; `details` lists every invalid field */
      422: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  listInvitations: {
    parameters: {
      query?: {
        page?: number;
        perPage?: number;
        countOnly?: "true";
        sort?: string;
        email?: string;
        role?: ("owner" | "admin" | "member")[];
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description OK */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data:
              | {
                  invitations: {
                    id: string;
                    email: string;
                    role: string;
                    status: string;
                    expiresAt: string;
                    createdAt: string;
                    inviter: {
                      user: {
                        name: string | null;
                        email: string;
                      };
                    };
                    organization?: {
                      id: string;
                      name: string;
                      slug: string;
                    };
                  }[];
                  total: number;
                  pageCount: number;
                  servedPage: number;
                }
              | {
                  count: number;
                };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  cancelInvitation: {
    parameters: {
      query?: never;
      header: {
        "Hvelv-Version"?: string;
        "Idempotency-Key": string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description OK */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              /** @constant */
              success: true;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  updateInvitationRole: {
    parameters: {
      query?: never;
      header: {
        "Hvelv-Version"?: string;
        "Idempotency-Key": string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": {
          /** @enum {string} */
          role: "admin" | "member";
        };
      };
    };
    responses: {
      /** @description OK */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              /** @constant */
              success: true;
              /** @enum {string} */
              role: "admin" | "member";
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Request body failed validation; `details` lists every invalid field */
      422: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  getLinkInvitationSettings: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
      };
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Invite settings */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              requireApproval?: boolean;
            } & {
              [key: string]: unknown;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  listLinkInvitationTemplates: {
    parameters: {
      query?: {
        content?: boolean;
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Templates */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              templates: (
                | {
                    id: string;
                    name: string;
                    linkTypeContext:
                      ("DOCUMENT" | "DATAROOM" | "FILE_REQUEST") | null;
                    isDefault: boolean;
                    createdAt: string;
                    updatedAt: string;
                  }
                | {
                    id: string;
                    name: string;
                    linkTypeContext:
                      ("DOCUMENT" | "DATAROOM" | "FILE_REQUEST") | null;
                    isDefault: boolean;
                    createdAt: string;
                    updatedAt: string;
                    subject: string;
                    body: string;
                  }
              )[];
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  getLinkInvitationTemplate: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Template */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              name: string;
              linkTypeContext:
                ("DOCUMENT" | "DATAROOM" | "FILE_REQUEST") | null;
              isDefault: boolean;
              createdAt: string;
              updatedAt: string;
              subject: string;
              body: string;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  listLinkPresets: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
        /** @description Optional. The `ETag` from an earlier GET; returns 304 with no body when the representation is unchanged. `*` matches any existing representation. */
        "If-None-Match"?: components["parameters"]["IfNoneMatch"];
      };
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Link presets */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              linkPresets: {
                id: string;
                name: string;
                isDefault: boolean;
                createdAt: string;
                updatedAt: string;
              }[];
              total: number;
              etag: string;
            };
          };
        };
      };
      /** @description Not modified. The cached representation is still valid; the response has no body. */
      304: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          ETag: components["headers"]["ETag"];
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  createLinkPreset: {
    parameters: {
      query?: never;
      header: {
        "Hvelv-Version"?: string;
        "Idempotency-Key": string;
      };
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": {
          name: string;
          email_protected?: boolean;
          /** @default false */
          email_authenticated?: boolean;
          allow_download?: boolean;
          enable_notification?: boolean;
          enable_password?: boolean;
          password?: string;
          enable_screenshot_protection?: boolean;
          enable_screen_fencing?: boolean;
          enable_index_file?: boolean;
          enable_search?: boolean;
          expires_at?: string | null;
          enable_allow_list?: boolean;
          allow_list?: string;
          enable_deny_list?: boolean;
          deny_list?: string;
          enable_custom_meta_tag?: boolean;
          meta_title?: string;
          meta_description?: string;
          meta_image?: string;
          meta_favicon?: string;
          enable_agreement?: boolean;
          agreement_id?: string;
          /** @description Allow viewer uploads on dataroom links using the preset. */
          viewer_upload_enabled?: boolean;
          /** @description Enable watermarking. */
          enable_watermark?: boolean;
          /** @description Saved watermark config to use. Mutually exclusive with the inline `watermark_*` fields. */
          watermark_config_id?: string;
          /** @description Watermark text. Supports {{company}}, {{device}}, {{expiry}}, {{sessionId}}, {{geo}}, {{email}}, {{date}}, {{time}}, {{link}} and {{ip}} placeholders. */
          watermark_text?: string;
          /** @description Logo image used as the watermark (with or without text). */
          watermark_image?: {
            /** @description Watermark logo. Either a base64 data URL (PNG/JPEG/WebP, uploaded on save) or an existing blob URL to keep. */
            url: string;
            /** @description Natural pixel width. */
            width: number;
            /** @description Natural pixel height. */
            height: number;
            /** @description Display width as a fraction of the page's shorter edge. */
            scale: number;
          };
          /** @description Tile the watermark across the page. */
          watermark_is_tiled?: boolean;
          /** @description Watermark position (e.g. center, top-left). */
          watermark_position?: string;
          /** @description Watermark rotation in degrees. */
          watermark_rotation?: number;
          /** @description Watermark color as hex, e.g. #000000. */
          watermark_color?: string;
          /** @description Watermark font size in points. */
          watermark_font_size?: number;
          /** @description Watermark opacity between 0 and 1. */
          watermark_opacity?: number;
          /**
           * @description Watermark font family.
           * @enum {string}
           */
          watermark_font_family?:
            | "helvetica"
            | "liberation-sans"
            | "liberation-sans-bold"
            | "liberation-sans-italic"
            | "liberation-sans-bold-italic";
          /**
           * @description Where the watermark is applied: both, viewer only, or downloads only.
           * @enum {string}
           */
          watermark_apply_on?: "both" | "view" | "download";
          enable_custom_fields?: boolean;
          custom_fields?: {
            /** @enum {string} */
            type:
              | "SHORT_TEXT"
              | "LONG_TEXT"
              | "NUMBER"
              | "PHONE_NUMBER"
              | "URL"
              | "CHECKBOX"
              | "SELECT"
              | "MULTI_SELECT";
            identifier: string;
            label: string;
            placeholder?: string;
            required?: boolean;
            options?: string[];
          }[];
          pause_when_muted?: boolean;
          disable_playback_speed_change?: boolean;
          disable_fast_forward?: boolean;
          /** @description Brand kit ID applied to links created with the preset. */
          brand_kit_id?: string | null;
          /** @description Tag IDs to apply to links created with the preset. */
          tag_ids?: string[];
        };
      };
    };
    responses: {
      /** @description Created preset */
      201: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              name: string;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Request body failed validation; `details` lists every invalid field */
      422: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  getLinkPreset: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Link preset */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              name: string;
              emailProtected: boolean | null;
              emailAuthenticated: boolean | null;
              allowDownload: boolean | null;
              enableNotification: boolean | null;
              enablePassword: boolean | null;
              enableScreenshotProtection: boolean | null;
              enableScreenFencing: boolean | null;
              enableSearch: boolean | null;
              expiresAt: string | null;
              enableAllowList: boolean | null;
              allowList: string[];
              enableDenyList: boolean | null;
              denyList: string[];
              enableCustomMetaTag: boolean | null;
              metaTitle: string | null;
              metaDescription: string | null;
              metaImage: string | null;
              metaFavicon: string | null;
              enableAgreement: boolean | null;
              agreementId: string | null;
              enableIndexFile: boolean | null;
              viewerUploadEnabled: boolean | null;
              enableWatermark: boolean | null;
              watermarkConfigId: string | null;
              watermarkConfig: {
                text?: string;
                image?: {
                  url: string;
                  width: number;
                  height: number;
                  scale: number;
                };
                isTiled?: boolean;
                color?: string;
                fontSize?: number;
                opacity?: number;
                rotation?: number;
                position?: string;
                fontFamily?: string;
                /** @enum {string} */
                applyOn?: "both" | "view" | "download";
              } | null;
              enableCustomFields: boolean | null;
              customFields:
                | {
                    type: string;
                    identifier: string;
                    label: string;
                    placeholder?: string;
                    required?: boolean;
                    options?: string[];
                  }[]
                | null;
              pauseWhenMuted: boolean | null;
              disablePlaybackSpeedChange: boolean | null;
              disableFastForward: boolean | null;
              brandKitId: string | null;
              tagIds: string[];
              isDefault: boolean;
              createdAt: string;
              updatedAt: string;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  deleteLinkPreset: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
        "Idempotency-Key"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Deleted */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              /** @constant */
              deleted: true;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  updateLinkPreset: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
        "Idempotency-Key"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": {
          name?: string;
          email_protected?: boolean;
          email_authenticated?: boolean;
          allow_download?: boolean;
          enable_notification?: boolean;
          enable_password?: boolean;
          password?: string;
          enable_screenshot_protection?: boolean;
          enable_screen_fencing?: boolean;
          enable_index_file?: boolean;
          enable_search?: boolean;
          expires_at?: string | null;
          enable_allow_list?: boolean;
          allow_list?: string;
          enable_deny_list?: boolean;
          deny_list?: string;
          enable_custom_meta_tag?: boolean;
          meta_title?: string;
          meta_description?: string;
          meta_image?: string;
          meta_favicon?: string;
          enable_agreement?: boolean;
          agreement_id?: string;
          /** @description Allow viewer uploads on dataroom links using the preset. */
          viewer_upload_enabled?: boolean;
          /** @description Enable watermarking. */
          enable_watermark?: boolean;
          /** @description Saved watermark config to use. Mutually exclusive with the inline `watermark_*` fields. */
          watermark_config_id?: string;
          /** @description Watermark text. Supports {{company}}, {{device}}, {{expiry}}, {{sessionId}}, {{geo}}, {{email}}, {{date}}, {{time}}, {{link}} and {{ip}} placeholders. */
          watermark_text?: string;
          /** @description Logo image used as the watermark (with or without text). */
          watermark_image?: {
            /** @description Watermark logo. Either a base64 data URL (PNG/JPEG/WebP, uploaded on save) or an existing blob URL to keep. */
            url: string;
            /** @description Natural pixel width. */
            width: number;
            /** @description Natural pixel height. */
            height: number;
            /** @description Display width as a fraction of the page's shorter edge. */
            scale: number;
          };
          /** @description Tile the watermark across the page. */
          watermark_is_tiled?: boolean;
          /** @description Watermark position (e.g. center, top-left). */
          watermark_position?: string;
          /** @description Watermark rotation in degrees. */
          watermark_rotation?: number;
          /** @description Watermark color as hex, e.g. #000000. */
          watermark_color?: string;
          /** @description Watermark font size in points. */
          watermark_font_size?: number;
          /** @description Watermark opacity between 0 and 1. */
          watermark_opacity?: number;
          /**
           * @description Watermark font family.
           * @enum {string}
           */
          watermark_font_family?:
            | "helvetica"
            | "liberation-sans"
            | "liberation-sans-bold"
            | "liberation-sans-italic"
            | "liberation-sans-bold-italic";
          /**
           * @description Where the watermark is applied: both, viewer only, or downloads only.
           * @enum {string}
           */
          watermark_apply_on?: "both" | "view" | "download";
          enable_custom_fields?: boolean;
          custom_fields?: {
            /** @enum {string} */
            type:
              | "SHORT_TEXT"
              | "LONG_TEXT"
              | "NUMBER"
              | "PHONE_NUMBER"
              | "URL"
              | "CHECKBOX"
              | "SELECT"
              | "MULTI_SELECT";
            identifier: string;
            label: string;
            placeholder?: string;
            required?: boolean;
            options?: string[];
          }[];
          pause_when_muted?: boolean;
          disable_playback_speed_change?: boolean;
          disable_fast_forward?: boolean;
          /** @description Brand kit ID applied to links created with the preset. */
          brand_kit_id?: string | null;
          /** @description Tag IDs to apply to links created with the preset. */
          tag_ids?: string[];
        };
      };
    };
    responses: {
      /** @description Link preset */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              name: string;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Request body failed validation; `details` lists every invalid field */
      422: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  listLinks: {
    parameters: {
      query?: {
        limit?: number;
        cursor?: string;
        starting_after?: string;
        ending_before?: string;
        before?: string;
        includeTotal?: "true" | "false";
        dataroomId?: string;
        documentId?: string;
        linkType?:
          | "DOCUMENT_LINK"
          | "DOCUMENT_PERSONAL_LINK"
          | "DATAROOM_LINK"
          | "FILE_REQUEST_LINK";
        isArchived?: "true" | "false";
        expand?: string;
        fields?: string;
        order?: "asc" | "desc";
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Links */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              name: string | null;
              linkType: string;
              documentId: string | null;
              dataroomId: string | null;
              /** @description Custom slug, if any. */
              key: string | null;
              /** @description Custom domain the link is served on; null for the app domain. */
              domain: string | null;
              /** @description The link to share. */
              url: string;
              /** @description Whether the dedicated /embed viewer is enabled for this link. */
              enableEmbed: boolean;
              /** @description Embed viewer URL; null unless embedding is enabled. */
              embedUrl: string | null;
              allowDownload: boolean;
              emailProtected: boolean;
              hasPassword: boolean;
              isActive: boolean;
              isArchived: boolean;
              expiresAt: string | null;
              viewsCount: number;
              tags: {
                id: string;
                name: string;
                color: string | null;
              }[];
              createdAt: string;
              updatedAt: string;
              document?: {
                id: string;
                name: string;
                pageCount: number | null;
                fileSize: number | null;
                downloadOnly: boolean;
                isArchived: boolean;
                viewsCount: number;
                createdAt: string;
                updatedAt: string;
              } | null;
              dataroom?: {
                id: string;
                name: string;
                isArchived: boolean;
                enableQA: boolean;
                purposeType: string | null;
                createdAt: string;
                updatedAt: string;
              } | null;
            }[];
            pagination: {
              /** @description Forward-direction cursor from the last served row: pass as `cursor`. Back pages always emit it so forward pagination can resume; null on the last forward page. */
              nextCursor: string | null;
              /**
               * @description Backward-direction cursor from the first served row: pass as `before`; null when there is no previous page.
               * @default null
               */
              prevCursor: string | null;
              hasMore: boolean;
              /**
               * @description `forward` follows the list's `order`; `back` walks against it.
               * @default forward
               * @enum {string}
               */
              direction: "forward" | "back";
            };
            /** @description Relay-style alias of the pagination cursors: `endCursor` mirrors `nextCursor`, `startCursor` mirrors `prevCursor` (both null when there is no page in that direction). Prefer `pagination.*`; `pageInfo` exists for Relay-compatible clients. */
            pageInfo: {
              hasNextPage: boolean;
              hasPreviousPage: boolean;
              startCursor: string | null;
              endCursor: string | null;
            };
            /** @description Present with `?includeTotal=true` when the list supplies a count. */
            totalCount?: number;
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  createLink: {
    parameters: {
      query?: never;
      header: {
        "Hvelv-Version"?: string;
        "Idempotency-Key": string;
      };
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": {
          /** @description Display name. */
          name?: string;
          /** @description Link description. */
          description?: string | null;
          /**
           * Format: uuid
           * @description Document to share. Mutually exclusive with dataroomId.
           */
          documentId?: string;
          /**
           * Format: uuid
           * @description Dataroom to share. Mutually exclusive with documentId.
           */
          dataroomId?: string;
          /**
           * Format: uuid
           * @description Viewer group for GROUP audience.
           */
          groupId?: string;
          /** @description Tag ids to attach. */
          tagIds?: string[];
          /** @description Custom viewer URL slug. */
          key?: string;
          /**
           * Format: uuid
           * @description Custom domain id.
           */
          domainId?: string;
          /**
           * @description Link type. Derived from dataroomId when omitted.
           * @enum {string}
           */
          linkType?:
            | "DOCUMENT_LINK"
            | "DATAROOM_LINK"
            | "DOCUMENT_PERSONAL_LINK"
            | "FILE_REQUEST_LINK";
          /**
           * @description Audience type.
           * @enum {string}
           */
          audienceType?: "GENERAL" | "GROUP" | "TEAM";
          /** @description Require email before viewing. */
          emailProtected?: boolean;
          /** @description Require OTP email verification. */
          emailAuthenticated?: boolean;
          /** @description Enable password protection. */
          enablePassword?: boolean;
          /** @description Link password (write-only). */
          password?: string;
          /** @description Allow viewers to download. */
          allowDownload?: boolean;
          /** @description ISO expiration, or null. */
          expiresAt?: string | null;
          enableAllowList?: boolean;
          /** @description Comma/newline separated allowed emails or domains. */
          allowList?: string;
          enableDenyList?: boolean;
          /** @description Comma/newline separated denied emails or domains. */
          denyList?: string;
          enableScreenshotProtection?: boolean;
          enableScreenFencing?: boolean;
          enableSearch?: boolean;
          enableNotification?: boolean;
          pauseWhenMuted?: boolean;
          disablePlaybackSpeedChange?: boolean;
          disableFastForward?: boolean;
          enableIndexFile?: boolean;
          /** @description Require agreement acceptance. */
          enableAgreement?: boolean;
          /**
           * Format: uuid
           * @description Agreement document id.
           */
          agreementId?: string;
          enableWatermark?: boolean;
          /** Format: uuid */
          watermarkConfigId?: string;
          watermarkText?: string;
          /** @enum {string} */
          watermarkApplyOn?: "both" | "view" | "download";
          enableCustomMetaTag?: boolean;
          /** @description Allow rendering in the dedicated /embed viewer. */
          enableEmbed?: boolean;
          metaTitle?: string;
          metaDescription?: string;
          metaImage?: string;
          metaFavicon?: string;
          brandKitId?: string | null;
          enableCustomFields?: boolean;
          customFields?: {
            /** @enum {string} */
            type:
              | "SHORT_TEXT"
              | "LONG_TEXT"
              | "NUMBER"
              | "PHONE_NUMBER"
              | "URL"
              | "CHECKBOX"
              | "SELECT"
              | "MULTI_SELECT";
            identifier: string;
            label: string;
            placeholder?: string;
            required?: boolean;
            options?: string[];
          }[];
          viewerUploadEnabled?: boolean;
          viewerFolderUploadEnabled?: boolean;
          viewerUploadRoomFolderId?: string | null;
          viewerManagePermissions?: ("replace" | "version" | "delete")[];
          fileRequestNodeId?: string;
          fileRequestDataRoomId?: string;
          fileRequestDataRoomNodeId?: string;
          boardSectionIds?: string[];
          dataroomNewContentPermissionPolicy?:
            ("EXCLUDE" | "AUTO_INCLUDE" | "APPROVE_EACH") | null;
        };
      };
    };
    responses: {
      /** @description Created link */
      201: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          Location: components["headers"]["Location"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              name: string | null;
              linkType: string;
              documentId: string | null;
              dataroomId: string | null;
              /** @description Custom slug, if any. */
              key: string | null;
              /** @description Custom domain the link is served on; null for the app domain. */
              domain: string | null;
              /** @description The link to share. */
              url: string;
              /** @description Whether the dedicated /embed viewer is enabled for this link. */
              enableEmbed: boolean;
              /** @description Embed viewer URL; null unless embedding is enabled. */
              embedUrl: string | null;
              allowDownload: boolean;
              emailProtected: boolean;
              hasPassword: boolean;
              isActive: boolean;
              isArchived: boolean;
              expiresAt: string | null;
              viewsCount: number;
              tags: {
                id: string;
                name: string;
                color: string | null;
              }[];
              createdAt: string;
              updatedAt: string;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Request body failed validation; `details` lists every invalid field */
      422: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  checkLinkSlug: {
    parameters: {
      query: {
        linkSlug: string;
        domainSlug: string;
        linkId?: string;
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Availability */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              available: boolean;
              error: string | null;
            };
          };
        };
      };
      /** @description Invalid slug or domain */
      400: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  getLinksViewsCount: {
    parameters: {
      query?: {
        documentId?: string;
        dataRoomId?: string;
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Counts by link id */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              [key: string]: number;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  getLink: {
    parameters: {
      query?: {
        expand?: string;
        fields?: string;
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Link */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              name: string | null;
              linkType: string;
              documentId: string | null;
              dataroomId: string | null;
              /** @description Custom slug, if any. */
              key: string | null;
              /** @description Custom domain the link is served on; null for the app domain. */
              domain: string | null;
              /** @description The link to share. */
              url: string;
              /** @description Whether the dedicated /embed viewer is enabled for this link. */
              enableEmbed: boolean;
              /** @description Embed viewer URL; null unless embedding is enabled. */
              embedUrl: string | null;
              allowDownload: boolean;
              emailProtected: boolean;
              hasPassword: boolean;
              isActive: boolean;
              isArchived: boolean;
              expiresAt: string | null;
              viewsCount: number;
              tags: {
                id: string;
                name: string;
                color: string | null;
              }[];
              createdAt: string;
              updatedAt: string;
              document?: {
                id: string;
                name: string;
                pageCount: number | null;
                fileSize: number | null;
                downloadOnly: boolean;
                isArchived: boolean;
                viewsCount: number;
                createdAt: string;
                updatedAt: string;
              } | null;
              dataroom?: {
                id: string;
                name: string;
                isArchived: boolean;
                enableQA: boolean;
                purposeType: string | null;
                createdAt: string;
                updatedAt: string;
              } | null;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  deleteLink: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
        "Idempotency-Key"?: string;
        "If-Match"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Archived */
      204: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description `If-Match` no longer matches; GET and retry */
      412: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  updateLink: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
        "Idempotency-Key"?: string;
        "If-Match"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": {
          name?: string;
          description?: string | null;
          key?: string;
          isActive?: boolean;
          isArchived?: boolean;
          groupId?: string | null;
          tagIds?: string[];
          /** @enum {string} */
          audienceType?: "GENERAL" | "GROUP" | "TEAM";
          domainId?: string | null;
          /** Format: uuid */
          dataRoomId?: string;
          emailProtected?: boolean;
          emailAuthenticated?: boolean;
          allowDownload?: boolean;
          enableNotification?: boolean;
          password?: string | null;
          enableScreenshotProtection?: boolean;
          enableScreenFencing?: boolean;
          enableSearch?: boolean;
          expiresAt?: string | null;
          allowList?: string[];
          denyList?: string[];
          enableAllowList?: boolean;
          enableDenyList?: boolean;
          enableCustomMetaTag?: boolean;
          enableCustomMetatag?: boolean;
          enableEmbed?: boolean;
          metaTitle?: string;
          metaDescription?: string;
          metaImage?: string;
          metaFavicon?: string;
          enableAgreement?: boolean;
          agreementId?: string | null;
          enableWatermark?: boolean;
          watermarkConfigId?: string | null;
          watermarkConfigJson?: {
            text: string;
            isTiled: boolean;
            position: string;
            rotation: number;
            color: string;
            fontSize: number;
            opacity: number;
            /** @enum {string} */
            fontFamily?:
              | "helvetica"
              | "liberation-sans"
              | "liberation-sans-bold"
              | "liberation-sans-italic"
              | "liberation-sans-bold-italic";
            /** @enum {string} */
            applyOn?: "both" | "view" | "download";
            image?: {
              url: string;
              width: number;
              height: number;
              scale: number;
            };
          };
          pauseWhenMuted?: boolean;
          disablePlaybackSpeedChange?: boolean;
          disableFastForward?: boolean;
          brandKitId?: string | null;
          enableIndexFile?: boolean;
          viewerUploadEnabled?: boolean;
          viewerFolderUploadEnabled?: boolean;
          viewerUploadRoomFolderId?: string | null;
          viewerManagePermissions?: ("replace" | "version" | "delete")[];
          boardSectionIds?: string[] | null;
          dataroomNewContentPermissionPolicy?:
            ("EXCLUDE" | "AUTO_INCLUDE" | "APPROVE_EACH") | null;
          customFieldsEnabled?: boolean;
          customFields?: {
            /** @enum {string} */
            type:
              | "SHORT_TEXT"
              | "LONG_TEXT"
              | "NUMBER"
              | "PHONE_NUMBER"
              | "URL"
              | "CHECKBOX"
              | "SELECT"
              | "MULTI_SELECT";
            identifier: string;
            label: string;
            placeholder?: string;
            required?: boolean;
            options?: string[];
          }[];
        };
      };
    };
    responses: {
      /** @description Link */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              name: string | null;
              linkType: string;
              documentId: string | null;
              dataroomId: string | null;
              /** @description Custom slug, if any. */
              key: string | null;
              /** @description Custom domain the link is served on; null for the app domain. */
              domain: string | null;
              /** @description The link to share. */
              url: string;
              /** @description Whether the dedicated /embed viewer is enabled for this link. */
              enableEmbed: boolean;
              /** @description Embed viewer URL; null unless embedding is enabled. */
              embedUrl: string | null;
              allowDownload: boolean;
              emailProtected: boolean;
              hasPassword: boolean;
              isActive: boolean;
              isArchived: boolean;
              expiresAt: string | null;
              viewsCount: number;
              tags: {
                id: string;
                name: string;
                color: string | null;
              }[];
              createdAt: string;
              updatedAt: string;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description `If-Match` no longer matches; GET and retry */
      412: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Request body failed validation; `details` lists every invalid field */
      422: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  listLinkCollectVisits: {
    parameters: {
      query?: {
        page?: number;
        perPage?: number;
        since?: string;
        until?: string;
        sort?: string;
        viewer?: string;
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Collect visits */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              visits: {
                viewId: string;
                viewedAt: string;
                viewerName: string | null;
                viewerEmail: string | null;
                viewerId: string | null;
                isEmailVerified: boolean;
                isInternal: boolean;
                isAgreementAccepted: boolean;
                linkId: string;
                linkName: string | null;
                uploadCount: number;
                uploads: {
                  documentId: string;
                  name: string;
                  folderCrumbs: {
                    id: string;
                    name: string;
                  }[];
                  dataRoomId: string | null;
                  type: string | null;
                  contentType: string | null;
                  uploadedAt: string;
                  uploadedByEmail: string | null;
                }[];
              }[];
              total: number;
              pageCount: number;
              servedPage: number;
              hasMore?: boolean;
              cursor?: {
                viewedAt: string;
                viewId: string;
              };
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  listLinkCustomFieldResponses: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Responses */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              responses: {
                viewId: string;
                viewerName: string | null;
                viewerEmail: string | null;
                viewedAt: string;
                submittedAt?: string;
                responses: {
                  identifier: string;
                  label: string;
                  response: string;
                }[];
              }[];
              total: number;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  getLinkCustomFieldResponse: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
        viewId: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Response */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              viewId: string;
              viewerName: string | null;
              viewerEmail: string | null;
              viewedAt: string;
              submittedAt: string;
              responses: {
                identifier: string;
                label: string;
                response: string;
              }[];
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  getLinkDetail: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Link detail */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              name: string | null;
              description: string | null;
              key: string | null;
              domainId: string | null;
              domain: {
                slug: string;
              } | null;
              linkType: string;
              expiresAt: string | null;
              emailProtected: boolean;
              emailAuthenticated: boolean;
              allowDownload: boolean | null;
              hasPassword: boolean;
              enableScreenshotProtection: boolean | null;
              enableScreenFencing: boolean | null;
              enableWatermark: boolean | null;
              enableAgreement: boolean | null;
              enableEmbed: boolean;
              enableNotification: boolean | null;
              isActive: boolean;
              isArchived: boolean;
              createdAt: string;
              updatedAt: string;
              documentId: string | null;
              dataRoomId: string | null;
              groupId: string | null;
              audienceType: string;
              group: {
                id: string;
                name: string;
              } | null;
              tags: {
                id: string;
                name: string;
                color: string | null;
              }[];
              _count: {
                views: number;
                invitationCampaigns: number;
              };
              document: {
                id: string;
                name: string;
                type: string | null;
                contentType: string | null;
                downloadOnly: boolean;
              } | null;
              dataroom: {
                id: string;
                name: string;
              } | null;
              allowList: string[];
              denyList: string[];
              allowListCount: number;
              denyListCount: number;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  duplicateLink: {
    parameters: {
      query?: never;
      header: {
        "Hvelv-Version"?: string;
        "Idempotency-Key": string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Duplicated link */
      201: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          Location: components["headers"]["Location"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              name: string | null;
              linkType: string;
              documentId: string | null;
              dataroomId: string | null;
              /** @description Custom slug, if any. */
              key: string | null;
              /** @description Custom domain the link is served on; null for the app domain. */
              domain: string | null;
              /** @description The link to share. */
              url: string;
              /** @description Whether the dedicated /embed viewer is enabled for this link. */
              enableEmbed: boolean;
              /** @description Embed viewer URL; null unless embedding is enabled. */
              embedUrl: string | null;
              allowDownload: boolean;
              emailProtected: boolean;
              hasPassword: boolean;
              isActive: boolean;
              isArchived: boolean;
              expiresAt: string | null;
              viewsCount: number;
              tags: {
                id: string;
                name: string;
                color: string | null;
              }[];
              createdAt: string;
              updatedAt: string;
              document?: {
                id: string;
                name: string;
                pageCount: number | null;
                fileSize: number | null;
                downloadOnly: boolean;
                isArchived: boolean;
                viewsCount: number;
                createdAt: string;
                updatedAt: string;
              } | null;
              dataroom?: {
                id: string;
                name: string;
                isArchived: boolean;
                enableQA: boolean;
                purposeType: string | null;
                createdAt: string;
                updatedAt: string;
              } | null;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  listLinkInvitationCampaigns: {
    parameters: {
      query?: {
        after?: string;
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Campaigns */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              pending: {
                id: string;
                recipientCount: number;
                pendingRecipientCount: number;
                scheduledAt: string | null;
                sentAt: string | null;
                createdAt: string;
                updatedAt: string;
                /** @enum {string} */
                status: "DRAFT" | "SCHEDULED";
              }[];
              history: {
                id: string;
                recipientCount: number;
                pendingRecipientCount: number;
                scheduledAt: string | null;
                sentAt: string | null;
                createdAt: string;
                updatedAt: string;
                /** @enum {string} */
                status: "SENDING" | "SENT" | "PARTIAL_FAILURE" | "CANCELLED";
              }[];
              historyNextCursor?: string;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  getLinkInvitationCampaign: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
        campaignId: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Campaign */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              subject: string;
              customMessage: string | null;
              templateId: string | null;
              /** @enum {string} */
              distributionMode: "SINGLE_LINK" | "PER_RECIPIENT_LINK";
              sendCopyToSender: boolean;
              /** @enum {string} */
              status:
                | "DRAFT"
                | "SCHEDULED"
                | "SENDING"
                | "SENT"
                | "PARTIAL_FAILURE"
                | "CANCELLED";
              scheduledAt: string | null;
              recipientEmails: string[];
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  listLinkInvitations: {
    parameters: {
      query?: {
        limit?: number;
        after?: string;
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Recipients */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              recipients: {
                id: string;
                recipientEmail: string;
                /** @enum {string} */
                status:
                  | "PENDING"
                  | "SENT"
                  | "CLICKED"
                  | "VIEWED"
                  | "UPLOADED"
                  | "REVOKED"
                  | "EXPIRED";
                sentAt: string | null;
                lastResentAt: string | null;
                firstViewedAt: string | null;
                resendCount: number;
                campaign: {
                  id: string;
                  /** @enum {string} */
                  status:
                    | "DRAFT"
                    | "SCHEDULED"
                    | "SENDING"
                    | "SENT"
                    | "PARTIAL_FAILURE"
                    | "CANCELLED";
                };
              }[];
              nextCursor?: string;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  createInvitation: {
    parameters: {
      query?: never;
      header: {
        "Hvelv-Version"?: string;
        "Idempotency-Key": string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": {
          /** @description Recipients to invite. */
          emails: string[];
          /** @description Email subject. */
          subject: string;
          /** @description Optional custom message. */
          message?: string | null;
          /**
           * @description SINGLE_LINK shares one URL; PER_RECIPIENT_LINK mints per-recipient links.
           * @enum {string}
           */
          distributionMode?: "SINGLE_LINK" | "PER_RECIPIENT_LINK";
        };
      };
    };
    responses: {
      /** @description Created invitation campaign */
      201: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              campaignId: string;
              linkId: string;
              recipientCount: number;
              outcome: string;
              scheduledAt: string | null;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Request body failed validation; `details` lists every invalid field */
      422: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  getLinkPermissions: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Link permissions */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              documentId: string | null;
              folderId: string | null;
              nodeId: string;
              canView: boolean;
              canDownload: boolean;
            }[];
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  updateLinkPermissions: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
        "Idempotency-Key"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": {
          /** @description Permission grants to apply. */
          permissions: {
            documentId?: string;
            folderId?: string;
            canView: boolean;
            canDownload: boolean;
          }[];
        };
      };
    };
    responses: {
      /** @description Updated link permissions */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              documentId: string | null;
              folderId: string | null;
              nodeId: string;
              canView: boolean;
              canDownload: boolean;
            }[];
            meta: {
              updated: number;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Request body failed validation; `details` lists every invalid field */
      422: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  retargetLink: {
    parameters: {
      query?: never;
      header: {
        "Hvelv-Version"?: string;
        "Idempotency-Key": string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": {
          /** @description Library document this link should serve. URL identity and access settings stay the same. */
          document_id?: string;
          documentId?: string;
        };
      };
    };
    responses: {
      /** @description Retargeted link */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            id: string;
            name: string | null;
            linkType: string;
            documentId: string | null;
            dataroomId: string | null;
            /** @description Custom slug, if any. */
            key: string | null;
            /** @description Custom domain the link is served on; null for the app domain. */
            domain: string | null;
            /** @description The link to share. */
            url: string;
            /** @description Whether the dedicated /embed viewer is enabled for this link. */
            enableEmbed: boolean;
            /** @description Embed viewer URL; null unless embedding is enabled. */
            embedUrl: string | null;
            allowDownload: boolean;
            emailProtected: boolean;
            hasPassword: boolean;
            isActive: boolean;
            isArchived: boolean;
            expiresAt: string | null;
            viewsCount: number;
            tags: {
              id: string;
              name: string;
              color: string | null;
            }[];
            createdAt: string;
            updatedAt: string;
            document?: {
              id: string;
              name: string;
              pageCount: number | null;
              fileSize: number | null;
              downloadOnly: boolean;
              isArchived: boolean;
              viewsCount: number;
              createdAt: string;
              updatedAt: string;
            } | null;
            dataroom?: {
              id: string;
              name: string;
              isArchived: boolean;
              enableQA: boolean;
              purposeType: string | null;
              createdAt: string;
              updatedAt: string;
            } | null;
            previous_document_id: string | null;
            cascaded_child_count: number;
            related_dataroom_ids: string[];
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Request body failed validation; `details` lists every invalid field */
      422: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  listLinkVisits: {
    parameters: {
      query?: {
        limit?: number;
        cursor?: string;
        starting_after?: string;
        ending_before?: string;
        before?: string;
        includeTotal?: "true" | "false";
        since?: string;
        until?: string;
        verifiedOnly?: "true" | "false";
        viewer?: string;
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Link visits */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              viewId: string;
              viewerId: string | null;
              viewerName: string | null;
              viewerEmail: string | null;
              isEmailVerified: boolean;
              isInternal: boolean;
              /** @description Whether the viewer accepted the agreement via clickwrap; this is not a drawn or cryptographic signature. */
              isAgreementAccepted: boolean;
              viewedAt: string;
              /** @description Engagement duration in milliseconds. */
              viewDurationTotal: number;
              viewCompletionPercentage: number;
              documentId: string | null;
              documentName: string | null;
              downloadedAt: string | null;
            }[];
            pagination: {
              /** @description Forward-direction cursor from the last served row: pass as `cursor`. Back pages always emit it so forward pagination can resume; null on the last forward page. */
              nextCursor: string | null;
              /**
               * @description Backward-direction cursor from the first served row: pass as `before`; null when there is no previous page.
               * @default null
               */
              prevCursor: string | null;
              hasMore: boolean;
              /**
               * @description `forward` follows the list's `order`; `back` walks against it.
               * @default forward
               * @enum {string}
               */
              direction: "forward" | "back";
            };
            /** @description Relay-style alias of the pagination cursors: `endCursor` mirrors `nextCursor`, `startCursor` mirrors `prevCursor` (both null when there is no page in that direction). Prefer `pagination.*`; `pageInfo` exists for Relay-compatible clients. */
            pageInfo: {
              hasNextPage: boolean;
              hasPreviousPage: boolean;
              startCursor: string | null;
              endCursor: string | null;
            };
            /** @description Present with `?includeTotal=true` when the list supplies a count. */
            totalCount?: number;
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  listMembers: {
    parameters: {
      query?: {
        page?: number;
        perPage?: number;
        sort?: string;
        user?: string;
        role?: ("owner" | "admin" | "member")[];
        membersJoinedFrom?: string;
        membersJoinedTo?: string;
        timezone?: string;
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description OK */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              members: {
                id: string;
                userId: string;
                /** @enum {string} */
                role: "owner" | "admin" | "member";
                createdAt: string;
                user: {
                  id: string;
                  name: string | null;
                  email: string;
                  image: string | null;
                };
              }[];
              total: number;
              pageCount: number;
              servedPage: number;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  inviteMember: {
    parameters: {
      query?: never;
      header: {
        "Hvelv-Version"?: string;
        "Idempotency-Key": string;
      };
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": {
          /** @description Valid email address; the invitee is lower-cased. */
          email: string;
          /**
           * @description Role to assign; defaults to member.
           * @enum {string}
           */
          role?: "member" | "admin";
        };
      };
    };
    responses: {
      /** @description OK */
      201: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              invitation: {
                id: string;
                email: string;
                /** @enum {string} */
                role: "owner" | "admin" | "member";
                status: string;
                expires_at: string;
                created_at: string;
              };
              /** @constant */
              warning?: "invitation_created_email_failed";
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Request body failed validation; `details` lists every invalid field */
      422: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  listMemberOptions: {
    parameters: {
      query?: {
        search?: string;
        dataRoomId?: string;
        includeIds?: string;
        all?: "0" | "1";
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Member options */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              members: {
                id: string;
                name: string | null;
                email: string;
              }[];
              truncated?: boolean;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  removeMember: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
        "Idempotency-Key"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description OK */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              /** @constant */
              deleted: true;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  updateMemberRole: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
        "Idempotency-Key"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": {
          /**
           * @description Owner is assigned only via ownership transfer.
           * @enum {string}
           */
          role: "admin" | "member";
        };
      };
    };
    responses: {
      /** @description OK */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              member: {
                id: string;
                /** @enum {string} */
                role: "owner" | "admin" | "member";
                user_id: string;
              };
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Request body failed validation; `details` lists every invalid field */
      422: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  getMemberOwnedContent: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description OK */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              documents: number;
              folders: number;
              datarooms: number;
              dataroom_folders: number;
              total: number;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  transferMemberContent: {
    parameters: {
      query?: never;
      header: {
        "Hvelv-Version"?: string;
        "Idempotency-Key": string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": {
          targetMemberId: string;
        };
      };
    };
    responses: {
      /** @description OK */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              transferred: {
                documents: number;
                folders: number;
                datarooms: number;
                dataroom_folders: number;
              };
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Request body failed validation; `details` lists every invalid field */
      422: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  createNode: {
    parameters: {
      query?: {
        space?: "personal" | "library";
      };
      header: {
        "Hvelv-Version"?: string;
        "Idempotency-Key": string;
      };
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": {
          /** @description Folder/section name. Sections default to Untitled Section. */
          name?: string;
          /** @description Parent folder ID. Omit or use `root` for a top-level folder. */
          parent_id?: string | null;
          parentId?: string | null;
          folder_id?: string | null;
          folderId?: string | null;
          before_node_id?: string | null;
          beforeNodeId?: string | null;
          after_node_id?: string | null;
          afterNodeId?: string | null;
          into_section_id?: string | null;
          intoSectionId?: string | null;
          /** @enum {string} */
          node_type?: "FOLDER" | "SECTION";
          /** @enum {string} */
          nodeType?: "FOLDER" | "SECTION";
        };
      };
    };
    responses: {
      /** @description Created node */
      201: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data:
              | {
                  id: string;
                  name: string;
                  parent_id: string | null;
                  organization_id: string;
                  created_at: string;
                  updated_at: string;
                }
              | {
                  id: string;
                  name: string;
                  parent_id: string | null;
                  organization_id: string;
                  node_type: string;
                  document_id?: string | null;
                };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Request body failed validation; `details` lists every invalid field */
      422: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  getNodeBreadcrumbs: {
    parameters: {
      query?: {
        folderId?: string;
        filter?: "organization" | "deleted";
        space?: "personal" | "library";
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Breadcrumbs */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              folders: {
                id: string | null;
                name: string;
              }[];
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  getNodeCount: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
      };
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Count */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              count: number;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  trashNode: {
    parameters: {
      query?: {
        space?: "personal" | "library";
      };
      header: {
        "Hvelv-Version"?: string;
        "Idempotency-Key": string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Trashed node */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              /** @constant */
              deleted: true;
              trashedFolderIds: string[];
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  updateNode: {
    parameters: {
      query?: {
        space?: "personal" | "library";
      };
      header: {
        "Hvelv-Version"?: string;
        "Idempotency-Key": string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json":
          | {
              name?: string;
              parent_id?: string | null;
              parentId?: string | null;
              folder_id?: string | null;
              folderId?: string | null;
              /** @enum {string} */
              toSpace?: "library" | "personal";
              /** @enum {string} */
              targetSpace?: "library" | "personal";
            }
          | {
              name?: string;
              parent_id?: string | null;
              parentId?: string | null;
              folder_id?: string | null;
              folderId?: string | null;
            };
      };
    };
    responses: {
      /** @description Updated node */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data:
              | {
                  id: string;
                  name: string;
                  parent_id: string | null;
                  organization_id: string;
                  created_at: string;
                  updated_at: string;
                }
              | {
                  id: string;
                  name: string;
                  parent_id: string | null;
                  organization_id: string;
                  node_type: string;
                  document_id?: string | null;
                };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Request body failed validation; `details` lists every invalid field */
      422: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  restoreNode: {
    parameters: {
      query?: {
        space?: "personal" | "library";
      };
      header: {
        "Hvelv-Version"?: string;
        "Idempotency-Key": string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Restored node */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data:
              | {
                  id: string;
                  name: string;
                  parent_id: string | null;
                  organization_id: string;
                  created_at: string;
                  updated_at: string;
                }
              | {
                  id: string;
                  name: string;
                  parent_id: string | null;
                  organization_id: string;
                  node_type: string;
                  document_id?: string | null;
                };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  listNotifications: {
    parameters: {
      query?: {
        cursorCreatedAt?: string;
        cursorId?: string;
        cursorSig?: string;
        limit?: number;
        category?: (
          | "VIEWS"
          | "QA_TASKS"
          | "AGREEMENTS"
          | "SHARING"
          | "UPLOADS"
          | "BILLING"
          | "SYSTEM"
        )[];
        unreadOnly?: "true" | "false";
        since?: string;
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Notifications */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              rows: {
                id: string;
                /** @enum {string} */
                kind:
                  | "VIEW_DOCUMENT"
                  | "VIEW_DATAROOM"
                  | "DOWNLOAD"
                  | "TASK_ASSIGNED"
                  | "TASK_DUE"
                  | "TASK_OVERDUE"
                  | "QUESTION_ASSIGNED"
                  | "QUESTION_ASKED"
                  | "QUESTION_ANSWERED"
                  | "TASK_COMMENTED"
                  | "SUBMISSION_RECEIVED"
                  | "QUESTION_STATUS"
                  | "TASK_STATUS"
                  | "SUBMISSION_APPROVED"
                  | "SUBMISSION_REJECTED"
                  | "AGREEMENT_ACCEPTED"
                  | "LINK_EXPIRING"
                  | "LINK_EXPIRED"
                  | "LINK_DISABLED"
                  | "INVITE_BOUNCED"
                  | "MEMBER_JOINED"
                  | "MEMBER_ROLE_CHANGED"
                  | "ROOM_MEMBER_ADDED"
                  | "ROOM_MEMBER_REMOVED"
                  | "CAMPAIGN_DONE"
                  | "ROOM_ARCHIVED"
                  | "ROOM_UNARCHIVED"
                  | "FILE_UPLOADED"
                  | "UPLOAD_BATCH_DONE"
                  | "TRIAL_ENDING"
                  | "TRIAL_ENDED"
                  | "SUBSCRIPTION_CHANGED"
                  | "SEAT_LIMIT"
                  | "SECURITY_ALERT"
                  | "AUDIT_EVENT"
                  | "WEBHOOK_FAILURE"
                  | "BULK_FAILED"
                  | "DOMAIN_INVALID"
                  | "WEBHOOK_DISABLED"
                  | "BULK_READY"
                  | "ONBOARDING_NUDGE"
                  | "DOCUMENT_STORAGE_LIMIT"
                  | "DOCUMENT_PROCESSING_FAILED"
                  | "DOMAIN_VERIFIED"
                  | "PAYMENT_FAILED";
                body: string | null;
                deepLink: string | null;
                subscriptionKey: string | null;
                count: number;
                readAt: string | null;
                createdAt: string;
              }[];
              /** @description Pass `cursorCreatedAt`/`cursorId`/`cursorSig` to fetch the next page; null on the last page. Forward-only. */
              nextCursor: {
                createdAt: string;
                id: string;
                sig: string;
              } | null;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  deleteNotifications: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
        "Idempotency-Key"?: string;
      };
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json":
          | {
              ids: string[];
              categories?: (
                | "VIEWS"
                | "QA_TASKS"
                | "AGREEMENTS"
                | "SHARING"
                | "UPLOADS"
                | "BILLING"
                | "SYSTEM"
              )[];
            }
          | {
              /** @constant */
              all: true;
              categories?: (
                | "VIEWS"
                | "QA_TASKS"
                | "AGREEMENTS"
                | "SHARING"
                | "UPLOADS"
                | "BILLING"
                | "SYSTEM"
              )[];
            };
      };
    };
    responses: {
      /** @description Deleted */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              deleted: number;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Request body failed validation; `details` lists every invalid field */
      422: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  getNotificationPreferences: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
      };
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Notification preferences */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              preferences: {
                /** @enum {string} */
                kind:
                  | "VIEW_DOCUMENT"
                  | "VIEW_DATAROOM"
                  | "DOWNLOAD"
                  | "TASK_ASSIGNED"
                  | "TASK_DUE"
                  | "TASK_OVERDUE"
                  | "QUESTION_ASSIGNED"
                  | "QUESTION_ASKED"
                  | "QUESTION_ANSWERED"
                  | "TASK_COMMENTED"
                  | "SUBMISSION_RECEIVED"
                  | "QUESTION_STATUS"
                  | "TASK_STATUS"
                  | "SUBMISSION_APPROVED"
                  | "SUBMISSION_REJECTED"
                  | "AGREEMENT_ACCEPTED"
                  | "LINK_EXPIRING"
                  | "LINK_EXPIRED"
                  | "LINK_DISABLED"
                  | "INVITE_BOUNCED"
                  | "MEMBER_JOINED"
                  | "MEMBER_ROLE_CHANGED"
                  | "ROOM_MEMBER_ADDED"
                  | "ROOM_MEMBER_REMOVED"
                  | "CAMPAIGN_DONE"
                  | "ROOM_ARCHIVED"
                  | "ROOM_UNARCHIVED"
                  | "FILE_UPLOADED"
                  | "UPLOAD_BATCH_DONE"
                  | "TRIAL_ENDING"
                  | "TRIAL_ENDED"
                  | "SUBSCRIPTION_CHANGED"
                  | "SEAT_LIMIT"
                  | "SECURITY_ALERT"
                  | "AUDIT_EVENT"
                  | "WEBHOOK_FAILURE"
                  | "BULK_FAILED"
                  | "DOMAIN_INVALID"
                  | "WEBHOOK_DISABLED"
                  | "BULK_READY"
                  | "ONBOARDING_NUDGE"
                  | "DOCUMENT_STORAGE_LIMIT"
                  | "DOCUMENT_PROCESSING_FAILED"
                  | "DOMAIN_VERIFIED"
                  | "PAYMENT_FAILED";
                inApp: boolean;
                email: boolean;
              }[];
              kinds: {
                /** @enum {string} */
                kind:
                  | "VIEW_DOCUMENT"
                  | "VIEW_DATAROOM"
                  | "DOWNLOAD"
                  | "TASK_ASSIGNED"
                  | "TASK_DUE"
                  | "TASK_OVERDUE"
                  | "QUESTION_ASSIGNED"
                  | "QUESTION_ASKED"
                  | "QUESTION_ANSWERED"
                  | "TASK_COMMENTED"
                  | "SUBMISSION_RECEIVED"
                  | "QUESTION_STATUS"
                  | "TASK_STATUS"
                  | "SUBMISSION_APPROVED"
                  | "SUBMISSION_REJECTED"
                  | "AGREEMENT_ACCEPTED"
                  | "LINK_EXPIRING"
                  | "LINK_EXPIRED"
                  | "LINK_DISABLED"
                  | "INVITE_BOUNCED"
                  | "MEMBER_JOINED"
                  | "MEMBER_ROLE_CHANGED"
                  | "ROOM_MEMBER_ADDED"
                  | "ROOM_MEMBER_REMOVED"
                  | "CAMPAIGN_DONE"
                  | "ROOM_ARCHIVED"
                  | "ROOM_UNARCHIVED"
                  | "FILE_UPLOADED"
                  | "UPLOAD_BATCH_DONE"
                  | "TRIAL_ENDING"
                  | "TRIAL_ENDED"
                  | "SUBSCRIPTION_CHANGED"
                  | "SEAT_LIMIT"
                  | "SECURITY_ALERT"
                  | "AUDIT_EVENT"
                  | "WEBHOOK_FAILURE"
                  | "BULK_FAILED"
                  | "DOMAIN_INVALID"
                  | "WEBHOOK_DISABLED"
                  | "BULK_READY"
                  | "ONBOARDING_NUDGE"
                  | "DOCUMENT_STORAGE_LIMIT"
                  | "DOCUMENT_PROCESSING_FAILED"
                  | "DOMAIN_VERIFIED"
                  | "PAYMENT_FAILED";
                /** @enum {string} */
                category:
                  | "VIEWS"
                  | "QA_TASKS"
                  | "AGREEMENTS"
                  | "SHARING"
                  | "UPLOADS"
                  | "BILLING"
                  | "SYSTEM";
              }[];
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  updateNotificationPreference: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
        "Idempotency-Key"?: string;
      };
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json":
          | {
              /** @enum {string} */
              kind:
                | "VIEW_DOCUMENT"
                | "VIEW_DATAROOM"
                | "DOWNLOAD"
                | "TASK_ASSIGNED"
                | "TASK_DUE"
                | "TASK_OVERDUE"
                | "QUESTION_ASSIGNED"
                | "QUESTION_ASKED"
                | "QUESTION_ANSWERED"
                | "TASK_COMMENTED"
                | "SUBMISSION_RECEIVED"
                | "QUESTION_STATUS"
                | "TASK_STATUS"
                | "SUBMISSION_APPROVED"
                | "SUBMISSION_REJECTED"
                | "AGREEMENT_ACCEPTED"
                | "LINK_EXPIRING"
                | "LINK_EXPIRED"
                | "LINK_DISABLED"
                | "INVITE_BOUNCED"
                | "MEMBER_JOINED"
                | "MEMBER_ROLE_CHANGED"
                | "ROOM_MEMBER_ADDED"
                | "ROOM_MEMBER_REMOVED"
                | "CAMPAIGN_DONE"
                | "ROOM_ARCHIVED"
                | "ROOM_UNARCHIVED"
                | "FILE_UPLOADED"
                | "UPLOAD_BATCH_DONE"
                | "TRIAL_ENDING"
                | "TRIAL_ENDED"
                | "SUBSCRIPTION_CHANGED"
                | "SEAT_LIMIT"
                | "SECURITY_ALERT"
                | "AUDIT_EVENT"
                | "WEBHOOK_FAILURE"
                | "BULK_FAILED"
                | "DOMAIN_INVALID"
                | "WEBHOOK_DISABLED"
                | "BULK_READY"
                | "ONBOARDING_NUDGE"
                | "DOCUMENT_STORAGE_LIMIT"
                | "DOCUMENT_PROCESSING_FAILED"
                | "DOMAIN_VERIFIED"
                | "PAYMENT_FAILED";
              inApp: boolean;
              email?: boolean;
            }
          | {
              /** @enum {string} */
              kind:
                | "VIEW_DOCUMENT"
                | "VIEW_DATAROOM"
                | "DOWNLOAD"
                | "TASK_ASSIGNED"
                | "TASK_DUE"
                | "TASK_OVERDUE"
                | "QUESTION_ASSIGNED"
                | "QUESTION_ASKED"
                | "QUESTION_ANSWERED"
                | "TASK_COMMENTED"
                | "SUBMISSION_RECEIVED"
                | "QUESTION_STATUS"
                | "TASK_STATUS"
                | "SUBMISSION_APPROVED"
                | "SUBMISSION_REJECTED"
                | "AGREEMENT_ACCEPTED"
                | "LINK_EXPIRING"
                | "LINK_EXPIRED"
                | "LINK_DISABLED"
                | "INVITE_BOUNCED"
                | "MEMBER_JOINED"
                | "MEMBER_ROLE_CHANGED"
                | "ROOM_MEMBER_ADDED"
                | "ROOM_MEMBER_REMOVED"
                | "CAMPAIGN_DONE"
                | "ROOM_ARCHIVED"
                | "ROOM_UNARCHIVED"
                | "FILE_UPLOADED"
                | "UPLOAD_BATCH_DONE"
                | "TRIAL_ENDING"
                | "TRIAL_ENDED"
                | "SUBSCRIPTION_CHANGED"
                | "SEAT_LIMIT"
                | "SECURITY_ALERT"
                | "AUDIT_EVENT"
                | "WEBHOOK_FAILURE"
                | "BULK_FAILED"
                | "DOMAIN_INVALID"
                | "WEBHOOK_DISABLED"
                | "BULK_READY"
                | "ONBOARDING_NUDGE"
                | "DOCUMENT_STORAGE_LIMIT"
                | "DOCUMENT_PROCESSING_FAILED"
                | "DOMAIN_VERIFIED"
                | "PAYMENT_FAILED";
              email: boolean;
            };
      };
    };
    responses: {
      /** @description Saved */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              /** @constant */
              ok: true;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Request body failed validation; `details` lists every invalid field */
      422: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  markNotificationsRead: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
        "Idempotency-Key"?: string;
      };
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json":
          | {
              ids: string[];
              categories?: (
                | "VIEWS"
                | "QA_TASKS"
                | "AGREEMENTS"
                | "SHARING"
                | "UPLOADS"
                | "BILLING"
                | "SYSTEM"
              )[];
            }
          | {
              /** @constant */
              all: true;
              categories?: (
                | "VIEWS"
                | "QA_TASKS"
                | "AGREEMENTS"
                | "SHARING"
                | "UPLOADS"
                | "BILLING"
                | "SYSTEM"
              )[];
            };
      };
    };
    responses: {
      /** @description Marked */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              marked: number;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Request body failed validation; `details` lists every invalid field */
      422: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  markNotificationsSeen: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
        "Idempotency-Key"?: string;
      };
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json":
          | {
              ids: string[];
              categories?: (
                | "VIEWS"
                | "QA_TASKS"
                | "AGREEMENTS"
                | "SHARING"
                | "UPLOADS"
                | "BILLING"
                | "SYSTEM"
              )[];
            }
          | {
              /** @constant */
              all: true;
              categories?: (
                | "VIEWS"
                | "QA_TASKS"
                | "AGREEMENTS"
                | "SHARING"
                | "UPLOADS"
                | "BILLING"
                | "SYSTEM"
              )[];
            };
      };
    };
    responses: {
      /** @description Seen */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              seen: number;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Request body failed validation; `details` lists every invalid field */
      422: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  markNotificationsUnread: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
        "Idempotency-Key"?: string;
      };
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": {
          ids: string[];
          categories?: (
            | "VIEWS"
            | "QA_TASKS"
            | "AGREEMENTS"
            | "SHARING"
            | "UPLOADS"
            | "BILLING"
            | "SYSTEM"
          )[];
        };
      };
    };
    responses: {
      /** @description Marked */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              marked: number;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Request body failed validation; `details` lists every invalid field */
      422: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  getUnreadNotificationCount: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
      };
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Unread and unseen counts */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              unread: number;
              unseen: number;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  getCurrentOrganization: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
      };
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Current organization */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              name: string;
              slug: string;
              timezone: string | null;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  updateCurrentOrganization: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
        "Idempotency-Key"?: string;
      };
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": {
          name?: string;
          slug?: string;
          logo?: string | null;
          description?: string | null;
          brandUrl?: string | null;
          socialLinks?: {
            [key: string]: string;
          } | null;
          timezone?: string | null;
          twoFactorRequired?: boolean;
        };
      };
    };
    responses: {
      /** @description Updated organization */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              name: string;
              slug: string;
              timezone: string | null;
              logo: string | null;
              description: string | null;
              brandUrl: string | null;
              socialLinks: {
                [key: string]: unknown;
              } | null;
              metadata: string | null;
              createdAt: string;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Missing permission for one or more fields */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Name or slug already in use */
      409: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Request body failed validation; `details` lists every invalid field */
      422: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  listTags: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
        /** @description Optional. The `ETag` from an earlier GET; returns 304 with no body when the representation is unchanged. `*` matches any existing representation. */
        "If-None-Match"?: components["parameters"]["IfNoneMatch"];
      };
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Tags */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              tags: {
                id: string;
                name: string;
                color: string | null;
                createdAt: string;
                updatedAt: string;
                _count: {
                  links: number;
                };
              }[];
              total: number;
              etag: string;
            };
          };
        };
      };
      /** @description Not modified. The cached representation is still valid; the response has no body. */
      304: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          ETag: components["headers"]["ETag"];
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  createTag: {
    parameters: {
      query?: never;
      header: {
        "Hvelv-Version"?: string;
        "Idempotency-Key": string;
      };
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": {
          /** @description Tag name. */
          name: string;
          color?: string | null;
        };
      };
    };
    responses: {
      /** @description Created tag */
      201: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              name: string;
              color: string | null;
              organizationId: string;
              createdAt: string;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Request body failed validation; `details` lists every invalid field */
      422: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  getTag: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Tag */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              name: string;
              color: string | null;
              organizationId: string;
              createdAt: string;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  deleteTag: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
        "Idempotency-Key"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Deleted tag */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              /** @constant */
              deleted: true;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  updateTag: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
        "Idempotency-Key"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": {
          name?: string;
          color?: string | null;
        };
      };
    };
    responses: {
      /** @description Tag */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              name: string;
              color: string | null;
              organizationId: string;
              createdAt: string;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Request body failed validation; `details` lists every invalid field */
      422: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  uploadImage: {
    parameters: {
      query?: never;
      header: {
        "Hvelv-Version"?: string;
        "Idempotency-Key": string;
      };
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        "multipart/form-data": {
          /**
           * Format: binary
           * @description Image file.
           */
          image: string;
          /** @enum {string} */
          imageType: "metadata" | "profile";
          /** @enum {string} */
          imageSubtype:
            "metaImage" | "metaFavicon" | "avatar" | "logo" | "banner";
          identifier?: string;
        };
      };
    };
    responses: {
      /** @description Uploaded image URL */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              url: string;
            };
          };
        };
      };
      /** @description Missing/invalid fields or unsupported image */
      400: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Image too large */
      413: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  createUpload: {
    parameters: {
      query?: never;
      header: {
        "Hvelv-Version"?: string;
        "Idempotency-Key": string;
      };
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": {
          /** @description File name with extension; becomes the default document name. */
          fileName: string;
          /** @description MIME type. */
          contentType: string;
          /** @description Exact size in bytes. Storage rejects any other length. */
          size: number;
        };
      };
    };
    responses: {
      /** @description Upload target */
      201: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              /** @description Pass to POST /documents or POST /documents/{id}/versions. */
              uploadId: string;
              /** @description The uploadId and part URLs stop working. */
              expiresAt: string;
              /** @description Send exactly these headers with every PUT. */
              headers: {
                [key: string]: string;
              };
              /** @description PUT each byte range to its URL in any order; one part for files up to 100 MiB. */
              parts: {
                partNumber: number;
                /** @description Exact bytes for this part. */
                size: number;
                /** @description Presigned PUT URL. */
                url: string;
              }[];
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Request body failed validation; `details` lists every invalid field */
      422: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  listViewers: {
    parameters: {
      query?: {
        limit?: number;
        cursor?: string;
        starting_after?: string;
        ending_before?: string;
        before?: string;
        includeTotal?: "true" | "false";
        search?: string;
        dataroomId?: string;
        order?: "asc" | "desc";
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Viewers */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              email: string;
              verified: boolean;
              invitedAt: string | null;
              isInternal: boolean;
              isArchived: boolean;
              viewsCount: number;
              uploadsCount: number;
              lastActivity: string | null;
              lastViewerName: string | null;
              createdAt: string;
              updatedAt: string;
            }[];
            pagination: {
              /** @description Forward-direction cursor from the last served row: pass as `cursor`. Back pages always emit it so forward pagination can resume; null on the last forward page. */
              nextCursor: string | null;
              /**
               * @description Backward-direction cursor from the first served row: pass as `before`; null when there is no previous page.
               * @default null
               */
              prevCursor: string | null;
              hasMore: boolean;
              /**
               * @description `forward` follows the list's `order`; `back` walks against it.
               * @default forward
               * @enum {string}
               */
              direction: "forward" | "back";
            };
            /** @description Relay-style alias of the pagination cursors: `endCursor` mirrors `nextCursor`, `startCursor` mirrors `prevCursor` (both null when there is no page in that direction). Prefer `pagination.*`; `pageInfo` exists for Relay-compatible clients. */
            pageInfo: {
              hasNextPage: boolean;
              hasPreviousPage: boolean;
              startCursor: string | null;
              endCursor: string | null;
            };
            /** @description Present with `?includeTotal=true` when the list supplies a count. */
            totalCount?: number;
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  createViewer: {
    parameters: {
      query?: never;
      header: {
        "Hvelv-Version"?: string;
        "Idempotency-Key": string;
      };
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": {
          /** Format: email */
          email: string;
          isInternal?: boolean;
          tags?: string[];
        };
      };
    };
    responses: {
      /** @description Created viewer */
      201: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              email: string;
              verified: boolean;
              invitedAt: string | null;
              isInternal: boolean;
              isArchived: boolean;
              viewsCount: number;
              lastActivity: string | null;
              lastViewerName: string | null;
              createdAt: string;
              updatedAt: string;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Request body failed validation; `details` lists every invalid field */
      422: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  getViewer: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Viewer */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              email: string;
              verified: boolean;
              invitedAt: string | null;
              isInternal: boolean;
              isArchived: boolean;
              viewsCount: number;
              lastActivity: string | null;
              lastViewerName: string | null;
              createdAt: string;
              updatedAt: string;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  deleteViewer: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
        "Idempotency-Key"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Archived */
      204: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  updateViewer: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
        "Idempotency-Key"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": {
          name?: string;
          isArchived?: boolean;
        };
      };
    };
    responses: {
      /** @description Viewer */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              email: string;
              isArchived: boolean;
              createdAt: string;
              updatedAt: string;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Request body failed validation; `details` lists every invalid field */
      422: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  listViewerInvitations: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Viewer invitations */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              invitations: {
                id: string;
                status: string;
                sentAt: string | null;
                lastResentAt: string | null;
                firstViewedAt: string | null;
                resendCount: number;
                campaign: {
                  status: string;
                  linkTypeContext: string;
                  link: {
                    id: string;
                    name: string | null;
                    contentName: string;
                  };
                };
              }[];
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  listViewerVisits: {
    parameters: {
      query?: {
        page?: number;
        perPage?: number;
        sort?: string;
        since?: string;
        until?: string;
        contentName?: string;
        cursor?: string;
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Viewer visits */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              visits: {
                id: string;
                contentName: string;
                contentId: string;
                /** @enum {string} */
                contentType: "document" | "dataroom" | "collect";
                viewDurationTotal: number;
                viewedAt: string;
                downloadedAt: string | null;
                viewCount: number;
                uploadCount: number;
                uploads: {
                  documentId: string;
                  name: string;
                  folderCrumbs: {
                    id: string;
                    name: string;
                  }[];
                  dataRoomId: string | null;
                  type: string | null;
                  contentType: string | null;
                  uploadedAt: string;
                  uploadedByEmail: string | null;
                }[];
                documentType: string | null;
                documentContentType: string | null;
                documentPageCount: number | null;
              }[];
              /** @description Matching rows; omitted on cursor pages read without a count. */
              total?: number;
              /** @description Pages at the requested size; omitted with `total`. */
              pageCount?: number;
              durationsIncomplete?: boolean;
              /** @description Duration sort was refused because the contact has more visits than can be ranked. */
              durationSortTruncated?: boolean;
              /** @description Keyset position for the next page (default order only). */
              nextCursor?: string;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  getVisitLinkClicks: {
    parameters: {
      query?: {
        linkId?: string;
        documentId?: string;
        timezone?: string;
        since?: string;
        until?: string;
        versionNumber?: string;
      };
      header?: {
        "Hvelv-Version"?: string;
        /** @description Optional. The `ETag` from an earlier GET; returns 304 with no body when the representation is unchanged. `*` matches any existing representation. */
        "If-None-Match"?: components["parameters"]["IfNoneMatch"];
      };
      path: {
        viewId: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Link click rows */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              timestamp: string;
              pageNumber?: string;
              versionNumber?: number;
              href: string;
              redirectUrl: string;
            }[];
          };
        };
      };
      /** @description Not modified. The cached representation is still valid; the response has no body. */
      304: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          ETag: components["headers"]["ETag"];
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  getVisitPageDuration: {
    parameters: {
      query?: {
        linkId?: string;
        documentId?: string;
        timezone?: string;
        since?: string;
        until?: string;
      };
      header?: {
        "Hvelv-Version"?: string;
        /** @description Optional. The `ETag` from an earlier GET; returns 304 with no body when the representation is unchanged. `*` matches any existing representation. */
        "If-None-Match"?: components["parameters"]["IfNoneMatch"];
      };
      path: {
        viewId: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Page duration rows */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              pageNumber: string;
              sumDuration: number;
              versionNumber?: number;
            }[];
          };
        };
      };
      /** @description Not modified. The cached representation is still valid; the response has no body. */
      304: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          ETag: components["headers"]["ETag"];
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  getVisitPlaybackSegments: {
    parameters: {
      query?: {
        linkId?: string;
        documentId?: string;
        timezone?: string;
        since?: string;
        until?: string;
      };
      header?: {
        "Hvelv-Version"?: string;
        /** @description Optional. The `ETag` from an earlier GET; returns 304 with no body when the representation is unchanged. `*` matches any existing representation. */
        "If-None-Match"?: components["parameters"]["IfNoneMatch"];
      };
      path: {
        viewId: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Playback segment rows */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              startTime: number;
              endTime: number;
              versionNumber?: number;
              time: number;
              playbackRate?: number;
              volume?: number;
              isMuted?: number;
              isFocused?: number;
              isFullscreen?: number;
            }[];
          };
        };
      };
      /** @description Not modified. The cached representation is still valid; the response has no body. */
      304: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          ETag: components["headers"]["ETag"];
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  getVisitUserAgent: {
    parameters: {
      query?: {
        linkId?: string;
        documentId?: string;
        timezone?: string;
        since?: string;
        until?: string;
      };
      header?: {
        "Hvelv-Version"?: string;
        /** @description Optional. The `ETag` from an earlier GET; returns 304 with no body when the representation is unchanged. `*` matches any existing representation. */
        "If-None-Match"?: components["parameters"]["IfNoneMatch"];
      };
      path: {
        viewId: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description User agent rows */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              device: string;
              browser: string;
              os: string;
              country: string;
              city: string;
            }[];
          };
        };
      };
      /** @description Not modified. The cached representation is still valid; the response has no body. */
      304: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          ETag: components["headers"]["ETag"];
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  listWatermarkConfigs: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
        /** @description Optional. The `ETag` from an earlier GET; returns 304 with no body when the representation is unchanged. `*` matches any existing representation. */
        "If-None-Match"?: components["parameters"]["IfNoneMatch"];
      };
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Watermark configs */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              watermarkConfigs: ({
                id: string;
              } & {
                [key: string]: unknown;
              })[];
              total: number;
              etag: string;
            };
          };
        };
      };
      /** @description Not modified. The cached representation is still valid; the response has no body. */
      304: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          ETag: components["headers"]["ETag"];
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  listWebhooks: {
    parameters: {
      query?: {
        limit?: number;
        cursor?: string;
        starting_after?: string;
        ending_before?: string;
        before?: string;
        includeTotal?: "true" | "false";
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Webhooks */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              targetUrl: string;
              description: string | null;
              operations: string[];
              hasSecret: boolean;
              secretRotatedAt: string | null;
              consecutiveFailures: number;
              /** @description Start of the current unbroken failure streak. Endpoints failing for 5 days are disabled. */
              failingSince: string | null;
              disabledAt: string | null;
              disabledReason: string | null;
              apiVersion: string;
              /** @description Configured custom header names. Values are write-only. */
              customHeaderNames: string[];
              createdAt: string;
              updatedAt: string;
            }[];
            pagination: {
              /** @description Forward-direction cursor from the last served row: pass as `cursor`. Back pages always emit it so forward pagination can resume; null on the last forward page. */
              nextCursor: string | null;
              /**
               * @description Backward-direction cursor from the first served row: pass as `before`; null when there is no previous page.
               * @default null
               */
              prevCursor: string | null;
              hasMore: boolean;
              /**
               * @description `forward` follows the list's `order`; `back` walks against it.
               * @default forward
               * @enum {string}
               */
              direction: "forward" | "back";
            };
            /** @description Relay-style alias of the pagination cursors: `endCursor` mirrors `nextCursor`, `startCursor` mirrors `prevCursor` (both null when there is no page in that direction). Prefer `pagination.*`; `pageInfo` exists for Relay-compatible clients. */
            pageInfo: {
              hasNextPage: boolean;
              hasPreviousPage: boolean;
              startCursor: string | null;
              endCursor: string | null;
            };
            /** @description Present with `?includeTotal=true` when the list supplies a count. */
            totalCount?: number;
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  listDeadLetters: {
    parameters: {
      query?: {
        limit?: number;
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Dead letters */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              outboxId: string;
              eventName: string;
              attempts: number;
              createdAt: string;
            }[];
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  listWebhookEvents: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
      };
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Webhook event catalog */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              events: string[];
              byObject: {
                [key: string]: string[];
              };
              apiVersion: string;
              signing: {
                spec: string;
                headers: {
                  id: string;
                  timestamp: string;
                  signature: string;
                };
                scheme: string;
                toleranceSeconds: number;
              };
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  getWebhook: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Webhook */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              id: string;
              targetUrl: string;
              description: string | null;
              operations: string[];
              hasSecret: boolean;
              secretRotatedAt: string | null;
              consecutiveFailures: number;
              /** @description Start of the current unbroken failure streak. Endpoints failing for 5 days are disabled. */
              failingSince: string | null;
              disabledAt: string | null;
              disabledReason: string | null;
              apiVersion: string;
              /** @description Configured custom header names. Values are write-only. */
              customHeaderNames: string[];
              createdAt: string;
              updatedAt: string;
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  listWebhookDeliveries: {
    parameters: {
      query?: {
        limit?: number;
        cursor?: string;
        starting_after?: string;
        ending_before?: string;
        before?: string;
        includeTotal?: "true" | "false";
        type?: string;
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Deliveries page */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              /** @description Delivery id (`spwh_…`), the same value sent as `webhook-id`. */
              id: string;
              eventId: string | null;
              /** @enum {string} */
              status:
                | "pending"
                | "running"
                | "retrying"
                | "paused"
                | "succeeded"
                | "failed";
              eventName: string;
              httpStatus: number | null;
              error: string | null;
              createdAt: string;
            }[];
            pagination: {
              /** @description Forward-direction cursor from the last served row: pass as `cursor`. Back pages always emit it so forward pagination can resume; null on the last forward page. */
              nextCursor: string | null;
              /**
               * @description Backward-direction cursor from the first served row: pass as `before`; null when there is no previous page.
               * @default null
               */
              prevCursor: string | null;
              hasMore: boolean;
              /**
               * @description `forward` follows the list's `order`; `back` walks against it.
               * @default forward
               * @enum {string}
               */
              direction: "forward" | "back";
            };
            /** @description Relay-style alias of the pagination cursors: `endCursor` mirrors `nextCursor`, `startCursor` mirrors `prevCursor` (both null when there is no page in that direction). Prefer `pagination.*`; `pageInfo` exists for Relay-compatible clients. */
            pageInfo: {
              hasNextPage: boolean;
              hasPreviousPage: boolean;
              startCursor: string | null;
              endCursor: string | null;
            };
            /** @description Present with `?includeTotal=true` when the list supplies a count. */
            totalCount?: number;
            /** @description Event types this endpoint subscribes to (filter options). */
            eventTypes: string[];
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  getWebhookDelivery: {
    parameters: {
      query?: never;
      header?: {
        "Hvelv-Version"?: string;
      };
      path: {
        id: string;
        deliveryId: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Delivery detail */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              /** @description Delivery id (`spwh_…`), the same value sent as `webhook-id`. */
              id: string;
              eventId: string | null;
              /** @enum {string} */
              status:
                | "pending"
                | "running"
                | "retrying"
                | "paused"
                | "succeeded"
                | "failed";
              eventName: string;
              httpStatus: number | null;
              error: string | null;
              createdAt: string;
              requestBodyPreview: string | null;
              responsePreview: string | null;
              requestBodySha256: string | null;
              responseBodySha256: string | null;
              targetUrl: string | null;
              attempts: {
                attemptNo: number;
                httpStatus: number | null;
                error: string | null;
                latencyMs: number | null;
                startedAt: string;
                finishedAt: string | null;
                requestBodyPreview: string | null;
                responsePreview: string | null;
              }[];
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Not found */
      404: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
  getWorkbenchTabLabels: {
    parameters: {
      query?: {
        dataroomId?: string;
        documentIds?: string;
        folderIds?: string;
        linkIds?: string;
      };
      header?: {
        "Hvelv-Version"?: string;
      };
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Tab labels */
      200: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          "X-RateLimit-Limit": components["headers"]["X-RateLimit-Limit"];
          "X-RateLimit-Remaining": components["headers"]["X-RateLimit-Remaining"];
          "X-RateLimit-Reset": components["headers"]["X-RateLimit-Reset"];
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            data: {
              labels: {
                [key: string]: {
                  name?: string;
                } & {
                  [key: string]: unknown;
                };
              };
            };
          };
        };
      };
      /** @description Missing, invalid, or expired API key */
      401: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description API key role lacks the required permission for this operation */
      403: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      /** @description Rate limit exceeded; back off for `Retry-After` seconds */
      429: {
        headers: {
          "X-Request-Id": components["headers"]["X-Request-Id"];
          "Hvelv-Version": components["headers"]["Hvelv-Version"];
          /** @description Seconds to wait before retrying. */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Error"];
        };
      };
      "4XX": components["responses"]["Error"];
      "5XX": components["responses"]["Error"];
    };
  };
}
