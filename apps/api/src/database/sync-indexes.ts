import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { getConnectionToken } from '@nestjs/mongoose';
import { Connection } from 'mongoose';
import { AppModule } from '../app.module';

async function syncIndexes() {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  try {
    const connection = app.get<Connection>(getConnectionToken());
    const modelNames = connection.modelNames();
    console.log(`Syncing indexes for ${modelNames.length} Mongoose models...`);

    for (const name of modelNames) {
      const model = connection.model(name);
      await model.syncIndexes();
      console.log(`  ✓ ${name}`);
    }

    console.log('All MongoDB indexes synchronized successfully.');
  } finally {
    await app.close();
  }
}

syncIndexes().catch((err) => {
  console.error('Failed to sync indexes:', err);
  process.exit(1);
});
