import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ExpressAdapter } from '@nestjs/platform-express';
import express, { Express, Request, Response } from 'express';
import { AppModule } from './app.module';
import { configureApp } from './app.factory';

let cachedExpressApp: Express | null = null;

async function getServerlessApp(): Promise<Express> {
  if (cachedExpressApp) {
    return cachedExpressApp;
  }

  const expressApp = express();
  const nestApp = await NestFactory.create(AppModule, new ExpressAdapter(expressApp), {
    bodyParser: false,
    logger: ['error', 'warn', 'log'],
  });

  configureApp(nestApp);
  await nestApp.init();

  cachedExpressApp = expressApp;
  return expressApp;
}

export default async function handler(req: Request, res: Response): Promise<void> {
  const app = await getServerlessApp();
  app(req, res);
}
