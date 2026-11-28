import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Permission } from '../models/access.model';
import { AuthService } from '../services/auth.service';

/**
 * Rota liberada só para quem tem a permissão (ou é ADMIN). Sem ela, volta para o início -
 * o menu já esconde o link, isto cobre quem digita a URL direto.
 */
export function permissionGuard(permission: Permission): CanActivateFn {
  return () => {
    if (inject(AuthService).can(permission)) {
      return true;
    }
    return inject(Router).createUrlTree(['/home']);
  };
}

/** Rota liberada para quem tem pelo menos uma das permissões (ou é ADMIN). Sem nenhuma, volta para o início. */
export function anyPermissionGuard(...permissions: Permission[]): CanActivateFn {
  return () => {
    const auth = inject(AuthService);
    if (permissions.some((permission) => auth.can(permission))) {
      return true;
    }
    return inject(Router).createUrlTree(['/home']);
  };
}

/** Rota só de administrador (usuários, dados do escritório). */
export const adminGuard: CanActivateFn = () =>
  inject(AuthService).isAdmin ? true : inject(Router).createUrlTree(['/home']);
