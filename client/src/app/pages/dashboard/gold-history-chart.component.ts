import { AfterViewInit, Component, ElementRef, Input, OnChanges, OnDestroy, ViewChild } from '@angular/core';
import { Chart } from 'chart.js/auto';
import { GoldRatePoint } from '../../services/gold-price.service';

@Component({
  selector: 'app-gold-history-chart',
  standalone: true,
  template: '<div class="chart-wrap"><canvas #canvas aria-label="30-day Hyderabad 24K gold rate history"></canvas></div>',
  styles: [':host { display: block; } .chart-wrap { position: relative; width: 100%; height: 190px; }'],
})
export class GoldHistoryChartComponent implements AfterViewInit, OnChanges, OnDestroy {
  @Input() points: GoldRatePoint[] = [];
  @Input() metal: 'gold' | 'silver' = 'gold';
  @ViewChild('canvas') canvas!: ElementRef<HTMLCanvasElement>;
  private chart?: Chart<'line'>;

  ngAfterViewInit(): void { this.render(); }
  ngOnChanges(): void { if (this.chart) this.render(); }
  ngOnDestroy(): void { this.chart?.destroy(); }

  private render(): void {
    if (!this.canvas) return;
    this.chart?.destroy();
    const color = getComputedStyle(document.documentElement).getPropertyValue('--app-primary-color').trim() || '#a95860';
    const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
    this.chart = new Chart(this.canvas.nativeElement, {
      type: 'line',
      data: {
        labels: this.points.map(point => {
          const [year, month, day] = point.date.split('-').map(Number);
          return new Date(year, month - 1, day).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
        }),
        datasets: [{
          label: this.metal === 'gold' ? '24K per gram' : 'Silver per kg',
          data: this.points.map(point => this.metal === 'gold'
            ? point.price24K
            : (point.priceSilverPerKg ?? 0)),
          borderColor: color,
          backgroundColor: color + '20',
          fill: true,
          tension: 0.35,
          pointRadius: 2,
          pointHoverRadius: 5,
          borderWidth: 2.5,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: item => rupees.format(Number(item.raw)) + (this.metal === 'gold' ? ' / g' : ' / kg') } },
        },
        scales: {
          x: { grid: { display: false }, ticks: { maxTicksLimit: 6, maxRotation: 0 } },
          y: { grid: { color: 'rgba(120, 130, 145, .14)' }, ticks: { callback: value => rupees.format(Number(value)) } },
        },
      },
    });
  }
}
