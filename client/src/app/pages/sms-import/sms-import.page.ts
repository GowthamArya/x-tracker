import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonInput, IonItem, IonLabel, IonTitle, IonToolbar } from '@ionic/angular/standalone';
import { ShortcutService } from '../../services/shortcut.service';
import { TitleCaseDirective } from '../../directives/title-case.directive';
import { MoneyPipe } from '../../pipes/money.pipe';

@Component({
  selector: 'app-sms-import',
  standalone: true,
  imports: [FormsModule, IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonInput, IonItem, IonLabel, IonTitle, IonToolbar, TitleCaseDirective, MoneyPipe],
  templateUrl: './sms-import.page.html',
  styleUrl: './sms-import.page.scss',
})
export class SmsImportPage implements OnInit {
  message = '';
  title = 'Bank SMS transaction';
  amount: number | null = null;
  transactionDate = new Date().toISOString().slice(0, 16);
  saving = false;
  error = '';

  constructor(
    private readonly shortcut: ShortcutService,
    private readonly router: Router,
  ) {}

  ngOnInit(): void {
    this.message = sessionStorage.getItem('xtracker_pending_sms') ?? '';
    if (this.message) localStorage.removeItem('xtracker_post_login_path');
    const amountMatch = this.message.match(/(?:₹|\bINR\b|\bRs\.?\s*)\s*([\d,]+(?:\.\d{1,2})?)/i);
    if (amountMatch) {
      const parsed = Number(amountMatch[1].replace(/,/g, ''));
      this.amount = Number.isFinite(parsed) && parsed > 0 ? parsed : null;
    }
  }

  save(): void {
    if (this.saving || !this.message || !this.title.trim() || !this.amount || this.amount <= 0) return;
    const parsedDate = new Date(this.transactionDate);
    if (Number.isNaN(parsedDate.getTime())) {
      this.error = 'Enter a valid transaction date and time.';
      return;
    }

    this.saving = true;
    this.error = '';
    this.shortcut.ingest({
      source: 'sms',
      title: this.title.trim(),
      body: this.message.slice(0, 5000),
      amount: this.amount,
      timestamp: parsedDate.toISOString(),
    }).subscribe({
      next: result => {
        this.saving = false;
        if (!result.accepted) {
          this.error = 'This message did not match your import rules. Review the SMS rules in Shortcut settings.';
          return;
        }
        sessionStorage.removeItem('xtracker_pending_sms');
        void this.router.navigateByUrl('/tabs/transactions');
      },
      error: () => {
        this.saving = false;
        this.error = 'The transaction could not be saved. Check your connection and try again.';
      },
    });
  }
}
