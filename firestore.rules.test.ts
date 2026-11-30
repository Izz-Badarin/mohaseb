/**
 * Firestore Security Rules Verification Specification (Dirty Dozen + RBAC Matrix)
 * Project: gen-lang-client-0535478344
 * Database: ai-studio-mohaseb-09733f6a-db51-4533-835c-da85b29a704d
 *
 * Designed for execution with @firebase/rules-unit-testing against Firestore Emulator.
 */

export const SECURITY_TEST_CASES = [
  // 1. Public Showcase & Inquiries
  {
    id: 'public-read-showcase',
    actor: 'unauthenticated',
    operation: 'get',
    path: 'public_showcase/main',
    expected: 'allow',
  },
  {
    id: 'public-read-erp-denied',
    actor: 'unauthenticated',
    operation: 'list',
    path: 'erp_clients',
    expected: 'deny',
  },
  {
    id: 'public-read-inquiries-denied',
    actor: 'unauthenticated',
    operation: 'list',
    path: 'public_inquiries',
    expected: 'deny',
  },
  {
    id: 'public-create-inquiry-valid',
    actor: 'unauthenticated',
    operation: 'create',
    path: 'public_inquiries/inq-1001',
    payload: {
      id: 'inq-1001',
      name: 'أحمد محمود',
      phone: '0599123456',
      status: 'new',
      createdAt: 'REQUEST_TIME',
      updatedAt: 'REQUEST_TIME',
    },
    expected: 'allow',
  },
  {
    id: 'public-create-inquiry-spoofed-status-denied',
    actor: 'unauthenticated',
    operation: 'create',
    path: 'public_inquiries/inq-1002',
    payload: {
      id: 'inq-1002',
      name: 'أحمد محمود',
      phone: '0599123456',
      status: 'closed',
      createdAt: 'REQUEST_TIME',
      updatedAt: 'REQUEST_TIME',
    },
    expected: 'deny',
  },

  // 2. Regular / Disabled User Blocks
  {
    id: 'regular-user-read-erp-denied',
    actor: 'regular_google_user',
    operation: 'list',
    path: 'erp_projects',
    expected: 'deny',
  },
  {
    id: 'regular-user-self-escalate-denied',
    actor: 'regular_google_user',
    operation: 'create',
    path: 'user_directory/random@gmail.com',
    payload: {
      email: 'random@gmail.com',
      fullName: 'Attacker',
      role: 'super_admin',
      status: 'active',
      createdAt: 'REQUEST_TIME',
      updatedAt: 'REQUEST_TIME',
    },
    expected: 'deny',
  },
  {
    id: 'disabled-user-read-erp-denied',
    actor: 'disabled_user',
    operation: 'get',
    path: 'erp_invoices/inv-1',
    expected: 'deny',
  },

  // 3. Viewer & Editor Boundaries
  {
    id: 'viewer-read-erp-allowed',
    actor: 'viewer',
    operation: 'list',
    path: 'erp_projects',
    expected: 'allow',
  },
  {
    id: 'viewer-write-erp-denied',
    actor: 'viewer',
    operation: 'create',
    path: 'erp_expenses/exp-1',
    expected: 'deny',
  },
  {
    id: 'editor-create-erp-allowed',
    actor: 'editor',
    operation: 'create',
    path: 'erp_clients/cli-1',
    expected: 'allow',
  },
  {
    id: 'editor-delete-erp-denied',
    actor: 'editor',
    operation: 'delete',
    path: 'erp_clients/cli-1',
    expected: 'deny',
  },
  {
    id: 'editor-list-users-denied',
    actor: 'editor',
    operation: 'list',
    path: 'user_directory',
    expected: 'deny',
  },

  // 4. Admin vs Super Admin Hierarchy
  {
    id: 'admin-list-users-allowed',
    actor: 'admin',
    operation: 'list',
    path: 'user_directory',
    expected: 'allow',
  },
  {
    id: 'admin-delete-super-admin-denied',
    actor: 'admin',
    operation: 'delete',
    path: 'user_directory/eng.izzbadarin@gmail.com',
    expected: 'deny',
  },
  {
    id: 'admin-promote-to-super-admin-denied',
    actor: 'admin',
    operation: 'create',
    path: 'user_directory/newuser@gmail.com',
    payload: {
      email: 'newuser@gmail.com',
      fullName: 'New User',
      role: 'super_admin',
      status: 'active',
      createdAt: 'REQUEST_TIME',
      updatedAt: 'REQUEST_TIME',
    },
    expected: 'deny',
  },
  {
    id: 'admin-write-critical-settings-denied',
    actor: 'admin',
    operation: 'update',
    path: 'workspace_settings/main',
    expected: 'deny',
  },
  {
    id: 'super-admin-write-critical-settings-allowed',
    actor: 'super_admin',
    operation: 'update',
    path: 'workspace_settings/main',
    expected: 'allow',
  },
  {
    id: 'super-admin-create-admin-allowed',
    actor: 'super_admin',
    operation: 'create',
    path: 'user_directory/newadmin@gmail.com',
    payload: {
      email: 'newadmin@gmail.com',
      fullName: 'New Admin',
      role: 'admin',
      status: 'active',
      createdAt: 'REQUEST_TIME',
      updatedAt: 'REQUEST_TIME',
    },
    expected: 'allow',
  },
] as const;
