import { createAccessControl } from "better-auth/plugins/access";
import {
  adminAc as orgAdminAc,
  defaultStatements as orgDefault,
  memberAc as orgMemberAc,
  ownerAc,
} from "better-auth/plugins/organization/access";

/** BA plugin hook config only; member/invitation statements stripped so BA routes deny. */
const ac = createAccessControl(orgDefault);

export const betterAuthRoles = {
  ac,
  roles: {
    owner: ac.newRole({ ...ownerAc.statements, member: [], invitation: [] }),
    admin: ac.newRole({ ...orgAdminAc.statements, member: [], invitation: [] }),
    member: ac.newRole({
      ...orgMemberAc.statements,
      member: [],
      invitation: [],
    }),
  },
};
