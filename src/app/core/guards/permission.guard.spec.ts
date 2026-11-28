import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, UrlTree } from '@angular/router';
import { Permission } from '../models/access.model';
import { AuthService } from '../services/auth.service';
import { anyPermissionGuard, permissionGuard } from './permission.guard';

describe('permissionGuard e anyPermissionGuard', () => {
  function run(guard: ReturnType<typeof anyPermissionGuard>, granted: Permission[]): boolean | UrlTree {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { can: (p: Permission) => granted.includes(p) } },
      ],
    });
    return TestBed.runInInjectionContext(() => guard({} as never, {} as never)) as boolean | UrlTree;
  }

  it('permissionGuard exige a permissão', () => {
    expect(run(permissionGuard('INVOICES_VIEW'), ['INVOICES_VIEW'])).toBeTrue();
    expect(run(permissionGuard('INVOICES_VIEW'), [])).toBeInstanceOf(UrlTree);
  });

  it('anyPermissionGuard libera com qualquer uma das permissões', () => {
    expect(run(anyPermissionGuard('INVOICES_VIEW', 'TAX_ASSESSMENT_VIEW'), ['TAX_ASSESSMENT_VIEW'])).toBeTrue();
    expect(run(anyPermissionGuard('INVOICES_VIEW', 'TAX_ASSESSMENT_VIEW'), ['INVOICES_VIEW'])).toBeTrue();
  });

  it('anyPermissionGuard sem nenhuma vai para /home', () => {
    const result = run(anyPermissionGuard('INVOICES_VIEW', 'TAX_ASSESSMENT_VIEW'), ['COMPANIES_VIEW']);
    expect(result instanceof UrlTree).toBeTrue();
    expect(TestBed.inject(Router).serializeUrl(result as UrlTree)).toBe('/home');
  });
});
