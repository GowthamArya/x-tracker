import { Directive, HostListener, Optional, Self } from '@angular/core';
import { NgModel } from '@angular/forms';

export function toTitleCase(value: string): string {
  return value.replace(/(^|\s)([a-z])/g, (_, prefix: string, char: string) => prefix + char.toUpperCase());
}

/**
 * Capitalizes the first letter of each word in text inputs as the user types.
 */
@Directive({
  selector: '[appTitleCase]',
  standalone: true
})
export class TitleCaseDirective {
  constructor(
    @Optional() @Self() private readonly ngModel: NgModel
  ) {}

  @HostListener('ionInput', ['$event'])
  onInput(event: CustomEvent): void {
    const value = String(event.detail?.value ?? '');
    if (toTitleCase(value) === value) {
      return;
    }

    Promise.resolve().then(() => {
      const current = String(this.ngModel?.value ?? '');
      const next = toTitleCase(current);
      if (next !== current) {
        this.ngModel.control.setValue(next);
      }
    });
  }

  @HostListener('ionBlur')
  onBlur(): void {
    const current = String(this.ngModel?.value ?? '');
    const next = toTitleCase(current).replace(/\s+/g, ' ').trim();
    if (next !== current) {
      this.ngModel.control.setValue(next);
    }
  }
}
