export function getDefaultRouteForRole(role: string | undefined): string {
  switch (role) {
    // 'superadmin' was collapsed into 'admin' (migration 022). Existing
    // sessions with the old role string still land on the admin shell.
    case 'superadmin':
    case 'admin':
      return '/admin';
    case 'owner':
      return '/org';
    case 'manager':
      return '/phone';
    default:
      return '/phone';
  }
}
