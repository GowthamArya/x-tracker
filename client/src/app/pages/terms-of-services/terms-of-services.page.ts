import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonContent } from '@ionic/angular/standalone';

@Component({
  selector: 'app-terms-of-services',
  templateUrl: './terms-of-services.page.html',
  styleUrls: ['./terms-of-services.page.scss', '../legal-page.scss'],
  imports: [IonContent, RouterLink],
})
export class TermsOfServicesPage {}
