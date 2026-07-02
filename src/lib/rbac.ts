const logger = {
  info: (...args: any[]) => console.log('[rbac] [INFO]', ...args),
  warn: (...args: any[]) => console.warn('[rbac] [WARN]', ...args),
  error: (...args: any[]) => console.error('[rbac] [ERROR]', ...args),
  debug: (...args: any[]) => console.debug('[rbac] [DEBUG]', ...args),
};

export type PermissionAction = 'create' | 'read' | 'update' | 'delete' | 'manage' | 'execute';

export interface PermissionCheck {
  module: string;
  action: PermissionAction | string;
  resource?: string;
  resourceId?: string;
}

export interface RoleDefinition {
  name: string;
  displayName: string;
  permissions: PermissionCheck[];
}

const SYSTEM_ROLES: Record<string, RoleDefinition> = {
  super_admin: {
    name: 'super_admin',
    displayName: '超级管理员',
    permissions: [{ module: '*', action: 'manage' }],
  },
  admin: {
    name: 'admin',
    displayName: '管理员',
    permissions: [
      { module: 'agents', action: 'manage' },
      { module: 'tasks', action: 'manage' },
      { module: 'knowledge', action: 'manage' },
      { module: 'conversations', action: 'manage' },
      { module: 'users', action: 'manage' },
      { module: 'organization', action: 'manage' },
      { module: 'enterprise', action: 'manage' },
      { module: 'marketing', action: 'manage' },
      { module: 'data', action: 'manage' },
      { module: 'monitoring', action: 'read' },
    ],
  },
  manager: {
    name: 'manager',
    displayName: '管理者',
    permissions: [
      { module: 'agents', action: 'read' },
      { module: 'agents', action: 'execute' },
      { module: 'tasks', action: 'manage' },
      { module: 'knowledge', action: 'read' },
      { module: 'conversations', action: 'manage' },
      { module: 'enterprise', action: 'read' },
      { module: 'marketing', action: 'read' },
      { module: 'data', action: 'read' },
    ],
  },
  user: {
    name: 'user',
    displayName: '普通用户',
    permissions: [
      { module: 'agents', action: 'read' },
      { module: 'agents', action: 'execute' },
      { module: 'tasks', action: 'read' },
      { module: 'knowledge', action: 'read' },
      { module: 'conversations', action: 'create' },
      { module: 'conversations', action: 'read' },
    ],
  },
  viewer: {
    name: 'viewer',
    displayName: '访客',
    permissions: [
      { module: 'agents', action: 'read' },
      { module: 'tasks', action: 'read' },
      { module: 'knowledge', action: 'read' },
      { module: 'conversations', action: 'read' },
    ],
  },
};

export function getRoleDefinition(roleName: string): RoleDefinition | undefined {
  return SYSTEM_ROLES[roleName];
}

export function getAllRoleDefinitions(): Record<string, RoleDefinition> {
  return { ...SYSTEM_ROLES };
}

export function checkPermission(
  userRole: string,
  userPermissions: string[] | undefined,
  required: PermissionCheck
): boolean {
  if (userPermissions?.includes('*')) {
    return true;
  }

  const roleDef = SYSTEM_ROLES[userRole];
  if (!roleDef) {
    logger.warn(`未知角色: ${userRole}`);
    return false;
  }

  for (const perm of roleDef.permissions) {
    if (perm.module === '*' && perm.action === 'manage') {
      return true;
    }

    if (perm.module === required.module || perm.module === '*') {
      if (perm.action === 'manage' || perm.action === required.action) {
        return true;
      }
    }
  }

  if (userPermissions) {
    const permKey = `${required.module}:${required.action}`;
    const moduleKey = `${required.module}:*`;
    if (userPermissions.includes(permKey) || userPermissions.includes(moduleKey)) {
      return true;
    }
  }

  return false;
}

export function getUserEffectivePermissions(userRole: string, userPermissions?: string[]): string[] {
  const roleDef = SYSTEM_ROLES[userRole];
  if (!roleDef) return userPermissions || [];

  const effectivePerms = new Set<string>();

  for (const perm of roleDef.permissions) {
    if (perm.module === '*' && perm.action === 'manage') {
      return ['*'];
    }
    effectivePerms.add(`${perm.module}:${perm.action}`);
    if (perm.action === 'manage') {
      ['create', 'read', 'update', 'delete', 'execute'].forEach(a => {
        effectivePerms.add(`${perm.module}:${a}`);
      });
    }
  }

  if (userPermissions) {
    for (const perm of userPermissions) {
      effectivePerms.add(perm);
    }
  }

  return Array.from(effectivePerms);
}

export function canAccessResource(
  userRole: string,
  userPermissions: string[] | undefined,
  userOrganizationId: string | undefined,
  resourceOrganizationId: string | undefined,
  required: PermissionCheck
): boolean {
  if (userRole === 'super_admin') {
    return true;
  }

  if (userOrganizationId && resourceOrganizationId && userOrganizationId !== resourceOrganizationId) {
    logger.warn(`组织隔离: 用户组织 ${userOrganizationId} 无法访问资源组织 ${resourceOrganizationId}`);
    return false;
  }

  return checkPermission(userRole, userPermissions, required);
}
