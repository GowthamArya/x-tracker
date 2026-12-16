import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { AlertController, IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonTitle, IonToolbar, ToastController } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { pencilOutline, trashOutline } from 'ionicons/icons';
import { Transaction } from '../../models/transaction.model';
import { TransactionsService } from '../../services/transactions.service';

@Component({
  selector: 'app-transaction-detail',
  standalone: true,
  imports: [CommonModule, IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonTitle, IonToolbar],
  templateUrl: './transaction-detail.page.html',
  styleUrl: './transaction-detail.page.scss',
})
export class TransactionDetailPage implements OnInit {
  transaction: Transaction | null = null;
  loading = true;
  error = '';

  constructor(
    private readonly route: ActivatedRoute,
    private readonly router: Router,
    private readonly transactions: TransactionsService,
    private readonly alerts: AlertController,
    private readonly toast: ToastController,
  ) {
    addIcons({ pencilOutline, trashOutline });
  }

  ngOnInit(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (!Number.isSafeInteger(id) || id <= 0) {
      void this.router.navigateByUrl('/tabs/transactions');
      return;
    }
    this.transactions.getTransactionById(id).subscribe({
      next: transaction => {
        this.transaction = transaction;
        this.loading = false;
      },
      error: () => {
        this.error = 'This transaction could not be loaded.';
        this.loading = false;
      },
    });
  }

  edit(): void {
    if (!this.transaction) return;
    void this.router.navigate(['/tabs/add-transaction'], { queryParams: { edit: this.transaction.id } });
  }

  async delete(): Promise<void> {
    if (!this.transaction) return;
    const alert = await this.alerts.create({
      header: 'Delete transaction?',
      message: `Delete “${this.transaction.title}” from your account?`,
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        { text: 'Delete', role: 'destructive', handler: () => this.confirmDelete() },
      ],
    });
    await alert.present();
  }

  private confirmDelete(): void {
    if (!this.transaction) return;
    this.transactions.deleteTransaction(this.transaction.id).subscribe({
      next: async () => {
        const toast = await this.toast.create({ message: 'Transaction deleted.', duration: 1600, position: 'bottom' });
        await toast.present();
        await this.router.navigateByUrl('/tabs/transactions');
      },
      error: async () => {
        const toast = await this.toast.create({ message: 'Could not delete the transaction.', duration: 1800, position: 'bottom' });
        await toast.present();
      },
    });
  }
}