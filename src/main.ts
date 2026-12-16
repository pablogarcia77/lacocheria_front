import { registerLocaleData } from '@angular/common';
import esAR from '@angular/common/locales/es-AR';
import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';

registerLocaleData(esAR);
bootstrapApplication(App, appConfig).catch((err) => console.error(err));
