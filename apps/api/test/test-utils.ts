import { INestApplication } from '@nestjs/common';
import { getConnectionToken, getModelToken } from '@nestjs/mongoose';
import { Test, TestingModule } from '@nestjs/testing';
import * as bcrypt from 'bcryptjs';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { Connection, Model } from 'mongoose';
import { Role, UserStatus } from '@barber-pos/shared';
import { configureApp } from '../src/app.factory';
import { User, UserDocument } from '../src/users/schemas/user.schema';

export interface TestContext {
  replSet: MongoMemoryReplSet;
  app: INestApplication;
  connection: Connection;
  ownerCreds: { email: string; password: string; phone: string };
}

export async function createTestApp(): Promise<TestContext> {
  let replSet: MongoMemoryReplSet | undefined;
  try {
    replSet = await MongoMemoryReplSet.create({
      replSet: { count: 1, storageEngine: 'wiredTiger' },
    });
    await replSet.waitUntilRunning();

    const uri = replSet.getUri('barber_pos_test');
    process.env.NODE_ENV = 'test';
    process.env.MONGODB_URI = uri;
    process.env.JWT_ACCESS_SECRET = 'test_access_secret_key_at_least_32_characters_long';
    process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_key_at_least_32_characters_long';
    process.env.FRONTEND_URL = 'http://localhost:5173';
    process.env.SWAGGER_ENABLED = 'false';

    // Import AppModule AFTER setting MONGODB_URI so ConfigModule reads the replica-set URI.
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { AppModule } = require('../src/app.module') as typeof import('../src/app.module');

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    const app = moduleFixture.createNestApplication({ bodyParser: false });
    configureApp(app);
    await app.init();

    const connection = app.get<Connection>(getConnectionToken());
    for (const name of connection.modelNames()) {
      await connection.model(name).syncIndexes();
    }

    const userModel = app.get<Model<UserDocument>>(getModelToken(User.name));
    const ownerCreds = {
      email: 'owner@testsalon.com',
      phone: '+919876500001',
      password: 'OwnerPassword1',
    };

    await userModel.create({
      fullName: 'Test Owner',
      email: ownerCreds.email,
      phone: ownerCreds.phone,
      passwordHash: await bcrypt.hash(ownerCreds.password, 10),
      role: Role.OWNER,
      permissions: [],
      status: UserStatus.ACTIVE,
    });

    return { replSet, app, connection, ownerCreds };
  } catch (err) {
    console.error('TEST SETUP ERROR:', err);
    if (replSet) {
      await replSet.stop().catch(() => {});
    }
    throw err;
  }
}

export async function destroyTestApp(ctx?: TestContext): Promise<void> {
  if (!ctx) return;
  if (ctx.app) await ctx.app.close();
  if (ctx.replSet) await ctx.replSet.stop();
}
