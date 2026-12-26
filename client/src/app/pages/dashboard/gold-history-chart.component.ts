import { AfterViewInit, Component, ElementRef, Input, OnChanges, OnDestroy, ViewChild } from '@angular/core';
import {
  CategoryScale,
  Chart,
  Filler,
  LineController,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip,
} from 'chart.js';
import type { ChartOptions } from 'chart.js';
import { GoldRatePoint } from '../../services/gold-price.service';

// Register only the chart.js parts this chart uses, so the whole library
// is not bundled.
Chart.register(CategoryScale, LinearScale, LineController, LineElement, PointElement, Filler, Tooltip);

@Component({
  selector: 'app-gold-history-chart',
  standalone: true,
  template: '<div class="chart-wrap"><canvas #canvas aria-label="Metal rate history"></canvas></div>',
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
    const color = this.metal === 'gold'
      ? '#c88a12'
      : '#64748b';
    const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
    const filteredPoints = this.points.filter(point => this.metal === 'gold'
      ? point.price24K > 0
      : (point.priceSilverPerKg ?? 0) > 0);
    this.chart = new Chart(this.canvas.nativeElement, {
      type: 'line',
      data: {
        labels: filteredPoints.map(point => {
          const [year, month, day] = point.date.split('-').map(Number);
          return new Date(year, month - 1, day).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
        }),
        datasets: [{
          label: this.metal === 'gold' ? '24K per gram' : 'Silver per kg',
          data: filteredPoints.map(point => this.metal === 'gold'
            ? point.price24K
            : (point.priceSilverPerKg ?? null)),
          borderColor: color,
          backgroundColor: color + '20',
          fill: true,
          tension: 0.35,
          pointRadius: 2.5,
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
