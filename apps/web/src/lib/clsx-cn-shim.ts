// Gives default-importers of "clsx" (e.g. react-pdf) a default export when
// Turbopack aliases clsx -> cn, which has named exports only.
export { clsx as default, clsx } from "cn";
