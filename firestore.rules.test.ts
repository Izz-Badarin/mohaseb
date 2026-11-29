/**
 * Firestore Security Rules Verification Matrix — Al-Rawafid Solar ERP
 * Documents unit assertions corresponding to security_spec.md Dirty Dozen threats.
 */

export interface RuleTestCase {
  name: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  actor: 'unauth' | 'unverified' | 'pending_user' | 'team_partner' | 'admin';
  expected: 'allow' | 'deny';
}

export const FIRESTORE_RULE_TESTS: RuleTestCase[] = [
  { name: 'Deny unauthenticated read on projects', collection: 'projects', operation: 'get', actor: 'unauth', expected: 'deny' },
  { name: 'Deny unauthenticated write on invoices', collection: 'invoices', operation: 'create', actor: 'unauth', expected: 'deny' },
  { name: 'Deny unverified email write on clients', collection: 'clients', operation: 'create', actor: 'unverified', expected: 'deny' },
  { name: 'Deny pending user self-assigning admin role', collection: 'users', operation: 'create', actor: 'pending_user', expected: 'deny' },
  { name: 'Deny partner escalating role on user profile update', collection: 'users', operation: 'update', actor: 'team_partner', expected: 'deny' },
  { name: 'Deny cross-workspace read on rawafid-main projects', collection: 'projects', operation: 'get', actor: 'pending_user', expected: 'deny' },
  { name: 'Allow bootstrap admin create/read/update in rawafid-main', collection: 'projects', operation: 'create', actor: 'admin', expected: 'allow' },
  { name: 'Allow team partner read/write within rawafid-main', collection: 'invoices', operation: 'update', actor: 'team_partner', expected: 'allow' },
  { name: 'Allow pending user read/write inside own ws-{uid}', collection: 'projects', operation: 'create', actor: 'pending_user', expected: 'allow' },
  { name: 'Allow team partner create dailyGoals inside rawafid-main', collection: 'dailyGoals', operation: 'create', actor: 'team_partner', expected: 'allow' },
  { name: 'Deny unauthenticated read on dailyGoals', collection: 'dailyGoals', operation: 'get', actor: 'unauth', expected: 'deny' },
  { name: 'Allow team partner create quotations inside rawafid-main', collection: 'quotations', operation: 'create', actor: 'team_partner', expected: 'allow' },
  { name: 'Deny unauthenticated read on quotations', collection: 'quotations', operation: 'get', actor: 'unauth', expected: 'deny' },
  { name: 'Allow team partner create wizardTemplates inside rawafid-main', collection: 'wizardTemplates', operation: 'create', actor: 'team_partner', expected: 'allow' },
  { name: 'Deny unknown collection access via default deny', collection: 'unknownCollection', operation: 'get', actor: 'admin', expected: 'deny' },
];
