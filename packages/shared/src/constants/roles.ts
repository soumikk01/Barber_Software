export enum Role {
  OWNER = 'OWNER',
  EMPLOYEE = 'EMPLOYEE',
}

export enum Permission {
  CREATE_BILLS = 'CREATE_BILLS',
  VIEW_OWN_BILLS = 'VIEW_OWN_BILLS',
  VIEW_PRODUCTS = 'VIEW_PRODUCTS',
  ADD_PRODUCTS = 'ADD_PRODUCTS',
  UPDATE_INVENTORY = 'UPDATE_INVENTORY',
  APPLY_DISCOUNTS = 'APPLY_DISCOUNTS',
  VIEW_CUSTOMERS = 'VIEW_CUSTOMERS',
  MANAGE_CUSTOMERS = 'MANAGE_CUSTOMERS',
}

export const ALL_PERMISSIONS: Permission[] = Object.values(Permission);

export const DEFAULT_EMPLOYEE_PERMISSIONS: Permission[] = [
  Permission.CREATE_BILLS,
  Permission.VIEW_OWN_BILLS,
  Permission.VIEW_PRODUCTS,
  Permission.VIEW_CUSTOMERS,
];

export const PERMISSION_LABELS: Record<Permission, string> = {
  [Permission.CREATE_BILLS]: 'Create bills',
  [Permission.VIEW_OWN_BILLS]: 'View own bills',
  [Permission.VIEW_PRODUCTS]: 'View products',
  [Permission.ADD_PRODUCTS]: 'Add products',
  [Permission.UPDATE_INVENTORY]: 'Update inventory',
  [Permission.APPLY_DISCOUNTS]: 'Apply discounts',
  [Permission.VIEW_CUSTOMERS]: 'View customers',
  [Permission.MANAGE_CUSTOMERS]: 'Manage customers',
};
