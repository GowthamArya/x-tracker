import { AfterViewInit, Component, DOCUMENT, ElementRef, inject, OnDestroy } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonToolbar } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { arrowForwardOutline, checkmarkCircleOutline, downloadOutline, logoGoogle, refreshOutline, shieldCheckmarkOutline, walletOutline } from 'ionicons/icons';
import { AppRelease, AppReleaseCheck } from '../../services/app-release.service';
import { AppUpdateService } from '../../services/app-update.service';
import { PlatformService } from '../../services/platform.service';

@Component({
  selector: 'app-public-home',
  templateUrl: './public-home.page.html',
  styleUrls: ['./public-home.page.scss'],
  imports: [IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonToolbar, RouterLink],
})
export class PublicHomePage implements AfterViewInit, OnDestroy {
  private readonly host = inject(ElementRef<HTMLElement>);
  private revealObserver?: IntersectionObserver;
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  private readonly document = inject(DOCUMENT);
  appRelease: AppRelease | null = null;
  appUpdateAvailable = false;
  appIsUpToDate = false;
  appReleaseLoading = false;
  appInstallLoading = false;
  appInstallMessage = '';

  constructor(
    readonly platform: PlatformService,
    private readonly appUpdate: AppUpdateService
  ) {
    addIcons({ arrowForwardOutline, checkmarkCircleOutline, downloadOutline, logoGoogle, refreshOutline, shieldCheckmarkOutline, walletOutline });
    this.configureSeo();
    if (platform.isAndroidApp || platform.showAndroidInstall) {
      void this.loadAndroidRelease();
    }
  }

  ngAfterViewInit(): void {
    const root = this.host.nativeElement as HTMLElement;
    const items = Array.from(root.querySelectorAll<HTMLElement>('[data-reveal]'));
    const reduceMotion = this.document.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (!items.length || reduceMotion || typeof IntersectionObserver === 'undefined') return;

    root.querySelector('.home-page')?.classList.add('reveal-ready');
    this.revealObserver = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('is-visible');
        this.revealObserver?.unobserve(entry.target);
      }
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });

    items.forEach((item, index) => {
      item.style.setProperty('--reveal-order', String(index % 3));
      this.revealObserver?.observe(item);
    });
  }

  ngOnDestroy(): void {
    this.revealObserver?.disconnect();
  }

  private async loadAndroidRelease(): Promise<void> {
    this.appReleaseLoading = true;
    this.appInstallMessage = '';
    try {
      const result = await this.appUpdate.load();
      if (!result) return;

      if ('updateAvailable' in result) {
        const check = result as AppReleaseCheck;
        this.appRelease = check.latest;
        this.appUpdateAvailable = check.updateAvailable;
        this.appIsUpToDate = !check.updateAvailable;
      } else {
        this.appRelease = result as AppRelease;
      }
    } catch (error) {
      console.error('Unable to load Android app release information', error);
      this.appInstallMessage = 'Android app information is unavailable right now.';
    } finally {
      this.appReleaseLoading = false;
    }
  }

  async installAndroidApp(): Promise<void> {
    if (!this.appRelease) await this.loadAndroidRelease();
    if (!this.appRelease) return;

    this.appInstallLoading = true;
    this.appInstallMessage = '';
    try {
      await this.appUpdate.installUpdate(this.appRelease);
      if (this.platform.isAndroidApp) {
        this.appInstallMessage = 'Android installer opened. Complete the update in the system prompt.';
      }
    } catch (error) {
      this.appInstallMessage = error instanceof Error
        ? error.message
        : 'Unable to start the Android download.';
    } finally {
      this.appInstallLoading = false;
    }
  }

  private configureSeo(): void {
    const pageTitle = 'X-Tracker | Personal and shared expense tracking';
    const description = 'Track everyday spending, shared accounts, and trip expenses in one clear view with X-Tracker.';
    const canonicalUrl = 'https://x-tracker.runasp.net/';

    this.title.setTitle(pageTitle);
    this.meta.updateTag({ name: 'description', content: description });
    this.meta.updateTag({ property: 'og:title', content: pageTitle });
    this.meta.updateTag({ property: 'og:description', content: description });
    this.meta.updateTag({ property: 'og:url', content: canonicalUrl });
    this.meta.updateTag({ name: 'twitter:title', content: pageTitle });
    this.meta.updateTag({ name: 'twitter:description', content: description });

    let canonical = this.document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonical) {
      canonical = this.document.createElement('link');
      canonical.rel = 'canonical';
      this.document.head.appendChild(canonical);
    }
    canonical.href = canonicalUrl;
  }
}
