export type TusProtocolError = {
  status_code?: number;
  body?: string;
  message?: string;
};

/** Tus errors are plain { status_code, body } objects by contract. */
export function throwTusError(error: TusProtocolError): never {
  // eslint-disable-next-line @typescript-eslint/only-throw-error
  throw error;
}
