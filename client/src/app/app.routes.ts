import { Routes } from '@angular/router';
import { TabsPage } from './layout/tabs/tabs.page';
import { authGuard } from './guards/auth.guard';
import { guestGuard } from './guards/guest.guard';

export const routes: Routes = [
  {
    path: 'shortcut-setup',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/shortcut-setup/shortcut-setup.component').then(m => m.ShortcutSetupComponent)
  },
  {
    path: 'sms-import',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/sms-import/sms-import.page').then(m => m.SmsImportPage)
  },
  {
    path: 'add-transaction',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/add-transaction-form/add-transaction.component').then(m => m.AddTransactionComponent)
  },
  {
    path: 'transactions',
    redirectTo: 'tabs/transactions',
    pathMatch: 'full',
  },
  {
    path: '',
    canActivate: [guestGuard],
    loadComponent: () => import('./pages/public-home/public-home.page').then(m => m.PublicHomePage)
  },
  {
    path: 'tabs',
    canActivate: [authGuard],
    component: TabsPage,
    children: [
      {
        path: '',
        redirectTo: 'dashboard',
        pathMatch: 'full',
      },
      {
        path: 'dashboard',
        loadComponent: () =>
          import('./pages/dashboard/dashboard.page').then(
            (m) => m.DashboardPage
          ),
      },
      {
        path: 'transactions',
        loadComponent: () =>
          import('./pages/transactions/transactions.page').then(
            (m) => m.TransactionsPage
          ),
      },
      {
        path: 'transactions/:id',
        loadComponent: () => import('./pages/transaction-detail/transaction-detail.page').then(m => m.TransactionDetailPage),
      },
      {
        path: 'reports',
        loadComponent: () =>
          import('./pages/reports/reports.page').then(
            (m) => m.ReportsPage
          ),
      },
      {
        path: 'trips',
        loadComponent: () => import('./pages/trips/trips.page').then(m => m.TripsPage)
      },
      {
        path: 'trips/create',
        loadComponent: () => import('./pages/trips/create-trip.page').then(m => m.CreateTripPage)
      },
      {
        path: 'trips/:id',
        loadComponent: () => import('./pages/trips/trip-detail.page').then(m => m.TripDetailPage)
      },
      {
        path: 'trips/:id/members',
        loadComponent: () => import('./pages/trips/members.page').then(m => m.MembersPage)
      },
      {
        path: 'trips/:id/invites',
        loadComponent: () => import('./pages/trips/trip-invites.page').then(m => m.TripInvitesPage)
      },
      {
        path: 'trips/:id/expenses/add',
        loadComponent: () => import('./pages/trips/expense-form.page').then(m => m.ExpenseFormPage)
      },
      {
        path: 'trips/:id/expenses/:expenseId',
        loadComponent: () => import('./pages/trips/expense-form.page').then(m => m.ExpenseFormPage)
      },
      {
        path: 'more',
        loadComponent: () =>
          import('./pages/more/more.page').then(
            (m) => m.MorePage
          ),
      },
      {
        path: 'gmail-imports',
        loadComponent: () => import('./pages/gmail-imports/gmail-imports.page').then(m => m.GmailImportsPage)
      },
      {
        path: 'add-transaction',
        loadComponent: () =>
          import('./pages/add-transaction/add-transaction.page').then(
            (m) => m.AddTransactionPage
          ),
      },
      {
        path: 'accounts',
        loadComponent: () => import('./pages/accounts/accounts.page').then( m => m.AccountsPage)
      },
      
    ],
  },
  {
    path: 'login',
    canActivate: [guestGuard],
    loadComponent: () => import('./pages/login/login.page').then( m => m.LoginPage)
  },
  {
    path: 'auth/callback',
    loadComponent: () => import('./pages/auth-callback/auth-callback.page').then(m => m.AuthCallbackPage)
  },
  {
    path: 'dashboard',
    redirectTo: 'tabs/dashboard',
    pathMatch: 'full',
  },
  {
    path: 'privacy-policy',
    loadComponent: () => import('./pages/privacy-policy/privacy-policy.page').then(m => m.PrivacyPolicyPage)
  },
  {
    path: 'terms-of-services',
    loadComponent: () => import('./pages/terms-of-services/terms-of-services.page').then(m => m.TermsOfServicesPage)
  },
  {
    path: 'contact-us',
    loadComponent: () => import('./pages/contact-us/contact-us.page').then(m => m.ContactUsPage)
  },
  {
    path: 'join/trip/:token',
    loadComponent: () => import('./pages/join-trip/join-trip.page').then(m => m.JoinTripPage)
  },
  {
    path: 'join/account/:token',
    loadComponent: () => import('./pages/join-account/join-account.page').then(m => m.JoinAccountPage)
  },
  {
    path: 'filters',
    loadComponent: () => import('./pages/filters/filters.page').then( m => m.FilterPage)
  },
  {
    path: 'home',
    loadComponent: () => import('./pages/public-home/public-home.page').then(m => m.PublicHomePage)
  },
  {
    path: '**',
    loadComponent: () => import('./pages/not-found/not-found.page').then(m => m.NotFoundPage)
  }
];
