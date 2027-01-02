import { inject, Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { OpenIdConfiguration } from '../config/openid-configuration';
import { StoragePersistenceService } from '../storage/storage-persistence.service';

const STORAGE_KEY = 'redirect';

@Injectable({ providedIn: 'root' })
export class AutoLoginService {
  private readonly storageService = inject(StoragePersistenceService);
  private readonly router = inject(Router);

  checkSavedRedirectRouteAndNavigate(
    config: OpenIdConfiguration | null,
    replaceUrl = false
  ): void {
    if (!config) {
      return;
    }
    const savedRouteForRedirect = this.getStoredRedirectRoute(config);

    if (savedRouteForRedirect != null) {
      this.deleteStoredRedirectRoute(config);
      this.router.navigateByUrl(savedRouteForRedirect, { replaceUrl });
    }
  }

  /**
   * Saves the redirect URL to storage.
   *
   * @param config The OpenId configuration.
   * @param url The redirect URL to save. Defaults to the current Angular Router URL.
   */
  saveRedirectRoute(config: OpenIdConfiguration | null, url?: string): void {
    if (!config) {
      return;
    }

    this.storageService.write(STORAGE_KEY, url ?? this.router.url, config);
  }

  /**
   * Removes the redirect URL from storage.
   */
  deleteStoredRedirectRoute(config: OpenIdConfiguration | null): void {
    if (!config) {
      return;
    }

    this.storageService.remove(STORAGE_KEY, config);
  }

  /**
   * Gets the stored redirect URL from storage.
   */
  private getStoredRedirectRoute(config: OpenIdConfiguration): string {
    return this.storageService.read(STORAGE_KEY, config);
  }
}
