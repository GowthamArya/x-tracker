import { AfterViewInit, Component, ElementRef, Input, OnChanges, OnDestroy, ViewChild } from '@angular/core';
import {
  CategoryScale,
  Chart,
  Legend,
  LineController,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip,
} from 'chart.js';
import type { ChartOptions } from 'chart.js';
import { ReportBucket } from '../../services/reports.service';

// Register only the chart.js parts this chart uses, so the whole library
// is not bundled.
Chart.register(CategoryScale, LinearScale, LineController, LineElement, PointElement, Legend, Tooltip);

@Component({
  selector: 'app-report-trend-chart',
  standalone: true,
  template: '<div class="chart-wrap"><canvas #canvas aria-label="Income and expenses trend"></canvas></div>',
  styles: ['.chart-wrap { position: relative; width: 100%; height: 260px; } @media (max-width: 560px) { .chart-wrap { height: 220px; } }'],
})
export class ReportTrendChartComponent implements AfterViewInit, OnChanges, OnDestroy {
  @Input() buckets: ReportBucket[] = [];
  @Input() period: 'week' | 'month' = 'month';
  @ViewChild('canvas') canvas!: ElementRef<HTMLCanvasElement>;

  private chart?: Chart<'line'>;

  ngAfterViewInit(): void { this.render(); }
  ngOnChanges(): void { if (this.chart) this.render(); }
  ngOnDestroy(): void { this.chart?.destroy(); }

  private render(): void {
    if (!this.canvas) return;
    this.chart?.destroy();
    const styles = getComputedStyle(document.documentElement);
    const incomeColor = styles.getPropertyValue('--ion-color-success').trim() || '#24845b';
    const expenseColor = styles.getPropertyValue('--ion-color-danger').trim() || '#c44d57';
    const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });

    this.chart = new Chart(this.canvas.nativeElement, {
      type: 'line',
      data: {
        labels: this.buckets.map((bucket, index) => this.formatDate(bucket.date, index)),
        datasets: [
          { label: 'Income', data: this.buckets.map(bucket => bucket.income), borderColor: incomeColor, backgroundColor: incomeColor, tension: 0.35, fill: false, pointRadius: 3, pointHoverRadius: 5, borderWidth: 2.5 },
          { label: 'Expenses', data: this.buckets.map(bucket => bucket.expenses), borderColor: expenseColor, backgroundColor: expenseColor, tension: 0.35, fill: false, pointRadius: 3, pointHoverRadius: 5, borderWidth: 2.5 },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { position: 'bottom', labels: { usePointStyle: true, boxWidth: 8, padding: 18 } },
          tooltip: { callbacks: { label: context => `${context.dataset.label}: ${money.format(Number(context.raw))}` } },
        },
        scales: {
          x: { grid: { display: false }, ticks: { maxRotation: 0, autoSkip: true } },
          y: { beginAtZero: true, grid: { color: 'rgba(120, 130, 145, .14)' }, ticks: { callback: value => money.format(Number(value)) } },
        },
      } satisfies ChartOptions<'line'>,
    });
  }

  private formatDate(date: string, index: number): string {
    if (this.period === 'month') return `W${index + 1}`;
    const [year, month, day] = date.slice(0, 10).split('-').map(Number);
    return new Date(year, month - 1, day).toLocaleDateString('en-IN', { weekday: 'short' });
  }
}
