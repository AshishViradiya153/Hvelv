"use server";

import {
  connectStorage as connectStorageImpl,
  disconnectStorage as disconnectStorageImpl,
} from "./orgStorageConnect";
import {
  getConnectedStorageMeta as getConnectedStorageMetaImpl,
  testConnectedStorage as testConnectedStorageImpl,
  testStorageConn as testStorageConnImpl,
} from "./orgStorageTest";

export async function getConnectedStorageMeta(
  ...args: Parameters<typeof getConnectedStorageMetaImpl>
) {
  return getConnectedStorageMetaImpl(...args);
}
export async function testConnectedStorage(
  ...args: Parameters<typeof testConnectedStorageImpl>
) {
  return testConnectedStorageImpl(...args);
}
export async function testStorageConn(
  ...args: Parameters<typeof testStorageConnImpl>
) {
  return testStorageConnImpl(...args);
}
export async function connectStorage(
  ...args: Parameters<typeof connectStorageImpl>
) {
  return connectStorageImpl(...args);
}
export async function disconnectStorage(
  ...args: Parameters<typeof disconnectStorageImpl>
) {
  return disconnectStorageImpl(...args);
}
