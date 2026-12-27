import type { UnwrapEnvelope } from "./envelope.js";
import { HvelvResources } from "./generated/resources/index.js";
import type { OperationResult } from "./operation.js";
import {
  type CursorPage,
  type CursorPageResponse,
  type PageFetcher,
} from "./pagination.js";
import {
  DEFAULT_MAX_RETRIES,
  HttpTransport,
  type HvelvClientOptions,
  type RawRequestInput,
  type RequestInput,
} from "./request.js";
import { DEFAULT_MAX_RETRY_DELAY, DEFAULT_RETRY_BASE_DELAY } from "./retry.js";
import {
  uploadDocument,
  uploadDocumentVersion,
  type UploadDocumentInput,
  type UploadDocumentVersionInput,
  type UploadOptions,
} from "./upload.js";

/** Hvelv API client: `new HvelvClient({ apiKey })`, then `client.links.list()`. */
export class HvelvClient extends HvelvResources {
  private readonly transport: HttpTransport;
  /** Fetch used for API calls and presigned uploads. */
  readonly fetch: typeof globalThis.fetch;
  /** Default retry count, also used by presigned uploads. */
  readonly maxRetries: number;
  readonly retryBaseDelay: number;
  readonly maxRetryDelay: number;

  constructor(options: HvelvClientOptions) {
    const transport = new HttpTransport(options);
    super(transport);
    this.transport = transport;
    this.fetch = options.fetch ?? globalThis.fetch;
    this.maxRetries = options.maxRetries ?? DEFAULT_MAX_RETRIES;
    this.retryBaseDelay = options.retryBaseDelay ?? DEFAULT_RETRY_BASE_DELAY;
    this.maxRetryDelay = options.maxRetryDelay ?? DEFAULT_MAX_RETRY_DELAY;
  }

  /** Low-level typed request; resources are generated on top of it. */
  request(input: RequestInput & { responseType: "text" }): Promise<string>;
  request(input: RequestInput & { responseType: "bytes" }): Promise<Uint8Array>;
  request<T>(
    input: RequestInput & { responseType?: "auto" | "json" | undefined },
  ): Promise<UnwrapEnvelope<T>>;
  request<T>(
    input: RequestInput,
  ): Promise<UnwrapEnvelope<T> | string | Uint8Array> {
    return this.transport.request<T>(input);
  }

  requestBytes(input: RequestInput): Promise<Uint8Array> {
    return this.transport.requestBytes(input);
  }

  requestPage<Page extends CursorPageResponse<Item>, Item>(
    input: RequestInput,
    fetchPage: PageFetcher<Item, Page>,
  ): Promise<CursorPage<Item, Page>> {
    return this.transport.requestPage(input, fetchPage);
  }

  /** Response escape hatch for streaming or headers not exposed elsewhere. */
  requestRaw(input: RawRequestInput): Promise<Response> {
    return this.transport.requestRaw(input);
  }

  /** Upload bytes through the presigned-upload flow, then create the document. */
  uploadDocument(
    input: UploadDocumentInput,
    options?: UploadOptions,
  ): Promise<OperationResult<"createDocument">> {
    return uploadDocument(this, input, options);
  }

  /** Upload bytes and attach them as a new version of an existing document. */
  uploadDocumentVersion(
    documentId: string,
    input: UploadDocumentVersionInput,
    options?: UploadOptions,
  ): Promise<OperationResult<"addDocumentVersion">> {
    return uploadDocumentVersion(this, documentId, input, options);
  }
}
