export const DATA_ROOM_PURPOSES = [
  {
    value: "M&A",
    label: "Mergers & Acquisitions",
    types: [
      {
        value: "SELL_SIDE_M&A",
        label: "Sell-Side M&A",
      },
      {
        value: "BUY_SIDE_M&A",
        label: "Buy-Side M&A",
      },
      {
        value: "MERGER",
        label: "Merger",
      },
      {
        value: "ACQUISITION",
        label: "Acquisition",
      },
      {
        value: "TARGETED_ACQUISITION",
        label: "Targeted Acquisition",
      },
      {
        value: "CARVE_OUT_DIVESTITURE",
        label: "Carve-Out / Divestiture",
      },
      {
        value: "POST_MERGER_INTEGRATION",
        label: "Post-Merger Integration",
      },
    ],
  },

  {
    value: "FUNDRAISING",
    label: "Fundraising & Capital Raising",
    types: [
      {
        value: "SEED_ROUND",
        label: "Seed Round",
      },
      {
        value: "SERIES_FUNDING",
        label: "Series A / B / C+",
      },
      {
        value: "GROWTH_EQUITY",
        label: "Growth Equity",
      },
      {
        value: "PRIVATE_EQUITY_INVESTMENT",
        label: "Private Equity Investment",
      },
      {
        value: "VENTURE_CAPITAL_INVESTMENT",
        label: "Venture Capital Investment",
      },
      {
        value: "STRATEGIC_INVESTMENT",
        label: "Strategic Investment",
      },
      {
        value: "PRIVATE_PLACEMENT",
        label: "Private Placement",
      },
      {
        value: "CORPORATE_FUNDRAISING",
        label: "Corporate Fundraising",
      },
      {
        value: "FUNDRAISING_OTHER",
        label: "Other Fundraising",
      },
    ],
  },

  {
    value: "DUE_DILIGENCE",
    label: "Due Diligence",
    types: [
      {
        value: "FINANCIAL_DUE_DILIGENCE",
        label: "Financial Due Diligence",
      },
      {
        value: "LEGAL_DUE_DILIGENCE",
        label: "Legal Due Diligence",
      },
      {
        value: "TAX_DUE_DILIGENCE",
        label: "Tax Due Diligence",
      },
      {
        value: "COMMERCIAL_DUE_DILIGENCE",
        label: "Commercial Due Diligence",
      },
      {
        value: "OPERATIONAL_DUE_DILIGENCE",
        label: "Operational Due Diligence",
      },
      {
        value: "TECHNICAL_DUE_DILIGENCE",
        label: "Technical / IT Due Diligence",
      },
      {
        value: "HR_DUE_DILIGENCE",
        label: "HR / Human Resources Due Diligence",
      },
      {
        value: "ENVIRONMENTAL_DUE_DILIGENCE",
        label: "Environmental Due Diligence",
      },
      {
        value: "VENDOR_DUE_DILIGENCE",
        label: "Vendor / Supplier Due Diligence",
      },
      {
        value: "INVESTMENT_DUE_DILIGENCE",
        label: "Investment Due Diligence",
      },
      {
        value: "DUE_DILIGENCE_OTHER",
        label: "Other Due Diligence",
      },
    ],
  },

  {
    value: "PRIVATE_EQUITY",
    label: "Private Equity & Venture Capital",
    types: [
      {
        value: "PE_DEAL_DUE_DILIGENCE",
        label: "PE Deal Due Diligence",
      },
      {
        value: "VC_INVESTMENT",
        label: "VC Investment",
      },
      {
        value: "PE_INVESTMENT",
        label: "PE Investment",
      },
      {
        value: "PORTFOLIO_COMPANY_REVIEW",
        label: "Portfolio Company Review",
      },
      {
        value: "LP_FUNDRAISING",
        label: "LP Fundraising",
      },
      {
        value: "LP_REPORTING",
        label: "LP Reporting",
      },
      {
        value: "FUND_DUE_DILIGENCE",
        label: "Fund Due Diligence",
      },
      {
        value: "SECONDARY_TRANSACTION",
        label: "Secondary Transaction",
      },
    ],
  },

  {
    value: "FINANCING",
    label: "Financing & Lending",
    types: [
      {
        value: "BANK_LOAN",
        label: "Bank Loan",
      },
      {
        value: "DEBT_FINANCING",
        label: "Debt Financing",
      },
      {
        value: "PRIVATE_CREDIT",
        label: "Private Credit",
      },
      {
        value: "SYNDICATED_LENDING",
        label: "Syndicated Lending",
      },
      {
        value: "MEZZANINE_FINANCING",
        label: "Mezzanine Financing",
      },
      {
        value: "REFINANCING",
        label: "Refinancing",
      },
      {
        value: "BOND_ISSUANCE",
        label: "Bond Issuance",
      },
      {
        value: "ASSET_BASED_LENDING",
        label: "Asset-Based Lending",
      },
      {
        value: "LOAN_PORTFOLIO_SALE",
        label: "Loan Portfolio Sale",
      },
      {
        value: "NON_PERFORMING_LOAN",
        label: "Non-Performing Loan (NPL) Sale",
      },
    ],
  },

  {
    value: "IPO_CAPITAL_MARKETS",
    label: "IPO & Capital Markets",
    types: [
      {
        value: "IPO",
        label: "Initial Public Offering (IPO)",
      },
      {
        value: "SECONDARY_PUBLIC_OFFERING",
        label: "Secondary Public Offering",
      },
      {
        value: "FOLLOW_ON_OFFERING",
        label: "Follow-On Offering",
      },
      {
        value: "SPAC",
        label: "SPAC / De-SPAC",
      },
      {
        value: "PIPE",
        label: "PIPE Transaction",
      },
      {
        value: "PUBLIC_BOND_ISSUE",
        label: "Public Bond Issue",
      },
      {
        value: "TENDER_OFFER",
        label: "Tender Offer",
      },
      {
        value: "PRE_IPO",
        label: "Pre-IPO Preparation",
      },
      {
        value: "CAPITAL_MARKETS_OTHER",
        label: "Other Capital Markets Transaction",
      },
    ],
  },

  {
    value: "REAL_ESTATE",
    label: "Real Estate",
    types: [
      {
        value: "PROPERTY_ACQUISITION",
        label: "Property Acquisition",
      },
      {
        value: "PROPERTY_SALE",
        label: "Property Sale",
      },
      {
        value: "PROPERTY_PORTFOLIO_SALE",
        label: "Property Portfolio Sale",
      },
      {
        value: "REAL_ESTATE_DUE_DILIGENCE",
        label: "Real Estate Due Diligence",
      },
      {
        value: "REAL_ESTATE_FINANCING",
        label: "Real Estate Financing",
      },
      {
        value: "PROPERTY_DEVELOPMENT",
        label: "Property Development",
      },
      {
        value: "JOINT_VENTURE_REAL_ESTATE",
        label: "Real Estate Joint Venture",
      },
      {
        value: "LEASE_DUE_DILIGENCE",
        label: "Lease / Tenant Due Diligence",
      },
      {
        value: "REAL_ESTATE_REFINANCING",
        label: "Real Estate Refinancing",
      },
      {
        value: "REAL_ESTATE_OTHER",
        label: "Other Real Estate Transaction",
      },
    ],
  },

  {
    value: "RESTRUCTURING",
    label: "Restructuring & Insolvency",
    types: [
      {
        value: "CORPORATE_RESTRUCTURING",
        label: "Corporate Restructuring",
      },
      {
        value: "DEBT_RESTRUCTURING",
        label: "Debt Restructuring",
      },
      {
        value: "INSOLVENCY",
        label: "Insolvency",
      },
      {
        value: "BANKRUPTCY",
        label: "Bankruptcy",
      },
      {
        value: "DISTRESSED_ASSET_SALE",
        label: "Distressed Asset Sale",
      },
      {
        value: "CREDITOR_PROCESS",
        label: "Creditor Process",
      },
      {
        value: "RESTRUCTURING_PLAN",
        label: "Restructuring Plan",
      },
      {
        value: "RESTRUCTURING_OTHER",
        label: "Other Restructuring / Insolvency",
      },
    ],
  },

  {
    value: "LEGAL_LITIGATION",
    label: "Legal & Litigation",
    types: [
      {
        value: "LITIGATION",
        label: "Litigation",
      },
      {
        value: "EDISCOVERY",
        label: "eDiscovery",
      },
      {
        value: "LEGAL_REVIEW",
        label: "Legal Review",
      },
      {
        value: "REGULATORY_INVESTIGATION",
        label: "Regulatory Investigation",
      },
      {
        value: "ARBITRATION",
        label: "Arbitration",
      },
      {
        value: "LEGAL_DISCLOSURE",
        label: "Legal Disclosure",
      },
      {
        value: "SETTLEMENT",
        label: "Settlement",
      },
      {
        value: "LEGAL_OTHER",
        label: "Other Legal Matter",
      },
    ],
  },

  {
    value: "AUDIT_COMPLIANCE",
    label: "Audit & Compliance",
    types: [
      {
        value: "EXTERNAL_AUDIT",
        label: "External Audit",
      },
      {
        value: "INTERNAL_AUDIT",
        label: "Internal Audit",
      },
      {
        value: "FINANCIAL_AUDIT",
        label: "Financial Audit",
      },
      {
        value: "REGULATORY_AUDIT",
        label: "Regulatory Audit",
      },
      {
        value: "COMPLIANCE_REVIEW",
        label: "Compliance Review",
      },
      {
        value: "REGULATORY_REVIEW",
        label: "Regulatory Review",
      },
      {
        value: "TAX_AUDIT",
        label: "Tax Audit",
      },
      {
        value: "CERTIFICATION_REVIEW",
        label: "Certification / Compliance Review",
      },
      {
        value: "AUDIT_OTHER",
        label: "Other Audit / Compliance",
      },
    ],
  },

  {
    value: "STRATEGIC_REVIEW",
    label: "Strategic Review",
    types: [
      {
        value: "STRATEGIC_ALTERNATIVES",
        label: "Strategic Alternatives Review",
      },
      {
        value: "SALE_EVALUATION",
        label: "Company Sale Evaluation",
      },
      {
        value: "CAPITAL_RAISE_EVALUATION",
        label: "Capital Raise Evaluation",
      },
      {
        value: "PARTNERSHIP_EVALUATION",
        label: "Partnership Evaluation",
      },
      {
        value: "DIVESTITURE_EVALUATION",
        label: "Divestiture Evaluation",
      },
      {
        value: "CORPORATE_STRATEGY_REVIEW",
        label: "Corporate Strategy Review",
      },
    ],
  },

  {
    value: "PARTNERSHIP_JOINT_VENTURE",
    label: "Partnerships & Joint Ventures",
    types: [
      {
        value: "JOINT_VENTURE",
        label: "Joint Venture",
      },
      {
        value: "STRATEGIC_PARTNERSHIP",
        label: "Strategic Partnership",
      },
      {
        value: "COMMERCIAL_PARTNERSHIP",
        label: "Commercial Partnership",
      },
      {
        value: "CO_DEVELOPMENT",
        label: "Co-Development",
      },
      {
        value: "DISTRIBUTION_PARTNERSHIP",
        label: "Distribution Partnership",
      },
      {
        value: "CHANNEL_PARTNERSHIP",
        label: "Channel Partnership",
      },
      {
        value: "PARTNERSHIP_OTHER",
        label: "Other Partnership",
      },
    ],
  },

  {
    value: "LICENSING_IP",
    label: "Licensing & Intellectual Property",
    types: [
      {
        value: "IP_LICENSING",
        label: "IP Licensing",
      },
      {
        value: "PATENT_LICENSING",
        label: "Patent Licensing",
      },
      {
        value: "TRADEMARK_LICENSING",
        label: "Trademark Licensing",
      },
      {
        value: "TECHNOLOGY_LICENSING",
        label: "Technology Licensing",
      },
      {
        value: "SOFTWARE_LICENSING",
        label: "Software Licensing",
      },
      {
        value: "IP_TRANSFER",
        label: "IP Transfer",
      },
      {
        value: "TECHNOLOGY_TRANSFER",
        label: "Technology Transfer",
      },
      {
        value: "IP_DUE_DILIGENCE",
        label: "IP Due Diligence",
      },
      {
        value: "LICENSING_OTHER",
        label: "Other Licensing / IP Transaction",
      },
    ],
  },

  {
    value: "PROJECT_INFRASTRUCTURE",
    label: "Project Finance & Infrastructure",
    types: [
      {
        value: "PROJECT_FINANCE",
        label: "Project Finance",
      },
      {
        value: "INFRASTRUCTURE_PROJECT",
        label: "Infrastructure Project",
      },
      {
        value: "ENERGY_PROJECT",
        label: "Energy Project",
      },
      {
        value: "CONSTRUCTION_PROJECT",
        label: "Construction Project",
      },
      {
        value: "PUBLIC_PRIVATE_PARTNERSHIP",
        label: "Public-Private Partnership (PPP)",
      },
      {
        value: "PROJECT_REFINANCING",
        label: "Project Refinancing",
      },
      {
        value: "PROJECT_ACQUISITION",
        label: "Project Acquisition",
      },
      {
        value: "PROJECT_OTHER",
        label: "Other Project / Infrastructure",
      },
    ],
  },

  {
    value: "LIFE_SCIENCES",
    label: "Life Sciences & Clinical Research",
    types: [
      {
        value: "CLINICAL_TRIAL",
        label: "Clinical Trial",
      },
      {
        value: "PHARMA_DEAL",
        label: "Pharmaceutical Transaction",
      },
      {
        value: "BIOTECH_DEAL",
        label: "Biotech Transaction",
      },
      {
        value: "LIFE_SCIENCES_LICENSING",
        label: "Life Sciences Licensing",
      },
      {
        value: "CLINICAL_DUE_DILIGENCE",
        label: "Clinical Due Diligence",
      },
      {
        value: "REGULATORY_SUBMISSION",
        label: "Regulatory Submission",
      },
      {
        value: "RESEARCH_COLLABORATION",
        label: "Research Collaboration",
      },
      {
        value: "LIFE_SCIENCES_INVESTMENT",
        label: "Life Sciences Investment",
      },
      {
        value: "LIFE_SCIENCES_OTHER",
        label: "Other Life Sciences Transaction",
      },
    ],
  },

  {
    value: "BOARD_GOVERNANCE",
    label: "Board & Corporate Governance",
    types: [
      {
        value: "BOARD_MEETING",
        label: "Board Meeting",
      },
      {
        value: "BOARD_REVIEW",
        label: "Board Review",
      },
      {
        value: "BOARD_MATERIALS",
        label: "Board Materials",
      },
      {
        value: "SHAREHOLDER_MEETING",
        label: "Shareholder Meeting",
      },
      {
        value: "CORPORATE_GOVERNANCE",
        label: "Corporate Governance",
      },
      {
        value: "EXECUTIVE_REVIEW",
        label: "Executive Review",
      },
      {
        value: "BOARD_OTHER",
        label: "Other Board / Governance",
      },
    ],
  },

  {
    value: "INVESTOR_RELATIONS",
    label: "Investor Relations & Reporting",
    types: [
      {
        value: "INVESTOR_REPORTING",
        label: "Investor Reporting",
      },
      {
        value: "QUARTERLY_INVESTOR_UPDATE",
        label: "Quarterly Investor Update",
      },
      {
        value: "ANNUAL_INVESTOR_REPORT",
        label: "Annual Investor Report",
      },
      {
        value: "LP_REPORTING",
        label: "LP Reporting",
      },
      {
        value: "SHAREHOLDER_COMMUNICATION",
        label: "Shareholder Communication",
      },
      {
        value: "INVESTOR_RELATIONS_OTHER",
        label: "Other Investor Relations",
      },
    ],
  },

  {
    value: "SECURE_REPOSITORY",
    label: "Secure Document Repository",
    types: [
      {
        value: "CORPORATE_RECORDS",
        label: "Corporate Records",
      },
      {
        value: "PERMANENT_ARCHIVE",
        label: "Permanent Archive",
      },
      {
        value: "PRE_TRANSACTION_PREPARATION",
        label: "Pre-Transaction Preparation",
      },
      {
        value: "CONFIDENTIAL_DOCUMENT_STORAGE",
        label: "Confidential Document Storage",
      },
      {
        value: "DOCUMENT_SHARING",
        label: "Secure Document Sharing",
      },
      {
        value: "COMPANY_DATA_ROOM",
        label: "General Company Data Room",
      },
      {
        value: "SECURE_REPOSITORY_OTHER",
        label: "Other Secure Repository",
      },
    ],
  },

  {
    value: "PROCUREMENT_TENDER",
    label: "Procurement & Tender",
    types: [
      {
        value: "RFP",
        label: "Request for Proposal (RFP)",
      },
      {
        value: "RFQ",
        label: "Request for Quotation (RFQ)",
      },
      {
        value: "TENDER",
        label: "Tender Process",
      },
      {
        value: "PUBLIC_PROCUREMENT",
        label: "Public Procurement",
      },
      {
        value: "VENDOR_SELECTION",
        label: "Vendor Selection",
      },
      {
        value: "BID_MANAGEMENT",
        label: "Bid Management",
      },
      {
        value: "PROCUREMENT_OTHER",
        label: "Other Procurement",
      },
    ],
  },

  {
    value: "OTHER",
    label: "Other",
    types: [
      {
        value: "OTHER",
        label: "Other",
      },
    ],
  },
] as const;
