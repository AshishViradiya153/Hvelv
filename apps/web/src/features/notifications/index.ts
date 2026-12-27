// Public surface of the notifications feature. Everything else is internal:
// import deep paths inside the feature, never extend this barrel speculatively.
export { encodeBody, plainBodyText } from "./shared/bodies";
export { notificationFilterSchema } from "./schemas/values";
export { NotificationsClient } from "./components/manager/NotificationsClient";
