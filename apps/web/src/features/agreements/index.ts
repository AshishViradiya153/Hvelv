export * from "./hooks/useAgreements";
export { default as useAgreements } from "./hooks/useAgreements";

export * from "./hooks/useAgreementPages";

export * from "./hooks/useAgreementAccessToken";

export { AgreementsClient } from "./components/manager/AgreementsClient";
export { ReplaceAgreementButton } from "./components/manager/dialogs/ReplaceAgreementButton";
export { AgreementAcceptanceTable } from "./components/AgreementAcceptanceTable";

export { default as useAgreementPages } from "./hooks/useAgreementPages";

export { AGREEMENT_FILE_EXTENSIONS } from "./shared/agreementFile";

export {
  AGREEMENT_FILE_TYPE_ERROR_MESSAGE,
  isSupportedAgreementFile,
} from "./shared";
