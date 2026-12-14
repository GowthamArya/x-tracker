import { Injectable } from '@angular/core';
import { registerPlugin } from '@capacitor/core';

interface SmsImportPlugin {
  consumeSharedMessage(): Promise<{ text: string | null }>;
}

const SmsImport = registerPlugin<SmsImportPlugin>('SmsImport');

@Injectable({ providedIn: 'root' })
export class AndroidSmsService {
  async consumeSharedMessage(): Promise<string | null> {
    try {
      const result = await SmsImport.consumeSharedMessage();
      return result.text?.trim() || null;
    } catch (error) {
      console.warn('Unable to receive a shared SMS message.', error);
      return null;
    }
  }
}
