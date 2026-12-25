import { sql } from "drizzle-orm";
import {
  boolean,
  foreignKey,
  index,
  integer,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { createId, utcTimestamp } from "./_shared.js";

export const User = pgTable(
  "User",
  {
    id: uuid().primaryKey().notNull().$defaultFn(createId),
    name: text().notNull(),
    email: text().notNull(),
    emailVerified: boolean().notNull(),
    image: text(),
    createdAt: utcTimestamp()
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    updatedAt: utcTimestamp()
      .notNull()
      .$defaultFn(() => new Date())
      .$onUpdate(() => new Date()),
    lastActiveOrganizationId: uuid(),
    twoFactorEnabled: boolean(),
    machineOrganizationId: uuid(),
  },
  (table) => [
    uniqueIndex("User_email_key").using("btree", table.email.asc().nullsLast()),
    index("User_machineOrganizationId_idx")
      .using("btree", table.machineOrganizationId.asc().nullsLast())
      .where(sql`${table.machineOrganizationId} IS NOT NULL`),
    index("User_lastActiveOrganizationId_idx").using(
      "btree",
      table.lastActiveOrganizationId.asc().nullsLast(),
    ),
    index("User_name_trgm_idx").using(
      "gin",
      table.name.asc().op("gin_trgm_ops"),
    ),
    index("User_email_trgm_idx").using(
      "gin",
      table.email.asc().op("gin_trgm_ops"),
    ),
  ],
);

export const Session = pgTable(
  "Session",
  {
    id: uuid().primaryKey().notNull().$defaultFn(createId),
    expiresAt: utcTimestamp().notNull(),
    token: text().notNull(),
    createdAt: utcTimestamp()
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    updatedAt: utcTimestamp()
      .notNull()
      .$defaultFn(() => new Date())
      .$onUpdate(() => new Date()),
    ipAddress: text(),
    userAgent: text(),
    userId: uuid().notNull(),
    activeOrganizationId: uuid(),
  },
  (table) => [
    index("Session_activeOrganizationId_idx").using(
      "btree",
      table.activeOrganizationId.asc().nullsLast(),
    ),
    index("Session_expiresAt_idx").using(
      "btree",
      table.expiresAt.asc().nullsLast(),
    ),
    uniqueIndex("Session_token_key").using(
      "btree",
      table.token.asc().nullsLast(),
    ),
    index("Session_userId_expiresAt_idx").using(
      "btree",
      table.userId.asc().nullsLast(),
      table.expiresAt.asc().nullsLast(),
    ),
    foreignKey({
      columns: [table.userId],
      foreignColumns: [User.id],
      name: "Session_userId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
  ],
);

export const Account = pgTable(
  "Account",
  {
    id: uuid().primaryKey().notNull().$defaultFn(createId),
    accountId: text().notNull(),
    providerId: text().notNull(),
    userId: uuid().notNull(),
    accessToken: text(),
    refreshToken: text(),
    idToken: text(),
    accessTokenExpiresAt: utcTimestamp(),
    refreshTokenExpiresAt: utcTimestamp(),
    scope: text(),
    password: text(),
    createdAt: utcTimestamp()
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    updatedAt: utcTimestamp()
      .notNull()
      .$defaultFn(() => new Date())
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("Account_accountId_idx").using(
      "btree",
      table.accountId.asc().nullsLast(),
    ),
    index("Account_providerId_accountId_idx").using(
      "btree",
      table.providerId.asc().nullsLast(),
      table.accountId.asc().nullsLast(),
    ),
    index("Account_userId_providerId_idx").using(
      "btree",
      table.userId.asc().nullsLast(),
      table.providerId.asc().nullsLast(),
    ),
    foreignKey({
      columns: [table.userId],
      foreignColumns: [User.id],
      name: "Account_userId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
  ],
);

/** Prefix shared by the unique index and every upsert conflict target; changing it needs a migration. */
export const APP_VERIFICATION_PREDICATE = sql`"identifier" LIKE 'otp:%'
  OR "identifier" LIKE 'link-verification:%'
  OR "identifier" LIKE 'link-preview:%'
  OR "identifier" LIKE '2fa-enroll:%'
  OR "identifier" LIKE '2fa-recovery:%'
  OR "identifier" LIKE 'pending-passkey-login:%'
  OR "identifier" LIKE 'totp-replay:%'
  OR "identifier" LIKE 'view-asset-bootstrap:%'`;

export const Verification = pgTable(
  "Verification",
  {
    id: uuid().primaryKey().notNull().$defaultFn(createId),
    identifier: text().notNull(),
    value: text().notNull(),
    expiresAt: utcTimestamp().notNull(),
    attempts: integer().default(0).notNull(),
    createdAt: utcTimestamp().default(sql`CURRENT_TIMESTAMP`),
    updatedAt: utcTimestamp()
      .$defaultFn(() => new Date())
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("Verification_expiresAt_idx").using(
      "btree",
      table.expiresAt.asc().nullsLast(),
    ),
    index("Verification_identifier_value_idx").using(
      "btree",
      table.identifier.asc().nullsLast(),
      table.value.asc().nullsLast(),
    ),
    // One live row per app-issued token: rows are read by identifier alone, so a duplicate would
    // make a valid code look invalid. better-auth shares identifiers by design and is excluded.
    uniqueIndex("Verification_app_identifier_key")
      .on(table.identifier)
      .where(APP_VERIFICATION_PREDICATE),
  ],
);

export const Passkey = pgTable(
  "Passkey",
  {
    id: uuid().primaryKey().notNull(),
    name: text(),
    publicKey: text().notNull(),
    userId: uuid().notNull(),
    credentialID: text().notNull(),
    counter: integer().notNull(),
    deviceType: text().notNull(),
    backedUp: boolean().notNull(),
    transports: text(),
    createdAt: utcTimestamp(),
    lastUsedAt: utcTimestamp(),
    aaguid: text(),
  },
  (table) => [
    uniqueIndex("Passkey_credentialID_key").using(
      "btree",
      table.credentialID.asc().nullsLast(),
    ),
    index("Passkey_userId_idx").using("btree", table.userId.asc().nullsLast()),
    foreignKey({
      columns: [table.userId],
      foreignColumns: [User.id],
      name: "Passkey_userId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
  ],
);

export const twoFactor = pgTable(
  "twoFactor",
  {
    id: uuid().primaryKey().notNull().$defaultFn(createId),
    userId: uuid().notNull(),
    secret: text().notNull(),
    backupCodes: text().notNull(),
    verified: boolean().default(false).notNull(),
    failedVerificationCount: integer().default(0).notNull(),
    lockedUntil: utcTimestamp(),
  },
  (table) => [
    uniqueIndex("twoFactor_userId_key").using(
      "btree",
      table.userId.asc().nullsLast(),
    ),
    foreignKey({
      columns: [table.userId],
      foreignColumns: [User.id],
      name: "twoFactor_userId_fkey",
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
  ],
);
