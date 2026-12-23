import { inject } from '@angular/core';
import { HttpContextToken, HttpInterceptorFn } from '@angular/common/http';
import { Capacitor } from '@capacitor/core';
import { finalize } from 'rxjs';
import { environment } from '../../environments/environment';
import { LoadingService } from '../services/loading.service';

/** Set this token to true on a request to hide the global loading overlay. */
export const SKIP_LOADING = new HttpContextToken<boolean>(() => false);

export const apiInterceptor: HttpInterceptorFn = (req, next) => {
  const apiUrl = environment.apiUrl;

  if (req.url.startsWith(apiUrl)) {
    const skipLoading = req.context.get(SKIP_LOADING);
    const loading = skipLoading ? null : inject(LoadingService);
    loading?.start();
    const isNativeRefresh = req.url.endsWith('/auth/refresh');
    const token = Capacitor.isNativePlatform() && !isNativeRefresh
      ? localStorage.getItem('xtracker_token')
      : null;

    const request = req.clone({
      withCredentials: true,
      setHeaders: token ? { Authorization: `Bearer ${token}` } : {},
    });

    return next(request).pipe(finalize(() => loading?.stop()));
  }

  return next(req);
};
