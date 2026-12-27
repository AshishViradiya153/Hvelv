import {
  delimiterForFileName,
  parseDelimitedText,
  type DelimitedParse,
} from "../lib/parseDelimitedText";

type ParseRequest = {
  id: number;
  text: string;
  fileName?: string | undefined;
};

type ParseReply = {
  id: number;
  result?: DelimitedParse | undefined;
  error?: string | undefined;
};

// In the worker bundle `self` is the worker global, but the DOM lib types it as
// Window; this one boundary cast is the only way to narrow the environment.
const ctx = self as unknown as {
  onmessage: ((event: MessageEvent<ParseRequest>) => void) | null;
  postMessage: (message: ParseReply) => void;
};

ctx.onmessage = (event: MessageEvent<ParseRequest>) => {
  const request = event.data;
  const id = request.id;

  try {
    const result = parseDelimitedText(
      request.text,
      delimiterForFileName(request.fileName),
    );
    ctx.postMessage({ id, result });
  } catch (err) {
    ctx.postMessage({
      id,
      error: err instanceof Error ? err.message : "Could not parse file.",
    });
  }
};
