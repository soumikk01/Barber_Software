import 'reflect-metadata';
import * as readline from 'readline';
import { NestFactory } from '@nestjs/core';
import { getModelToken } from '@nestjs/mongoose';
import * as bcrypt from 'bcryptjs';
import { Model } from 'mongoose';
import { Role, UserStatus, isValidNormalizedPhone, normalizePhone } from '@barber-pos/shared';
import { AppModule } from '../app.module';
import { User, UserDocument } from '../users/schemas/user.schema';
import { ShopService } from '../shop/shop.service';

function prompt(question: string): Promise<string> {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

async function run() {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  try {
    const userModel = app.get<Model<UserDocument>>(getModelToken(User.name));
    const shopService = app.get(ShopService);

    const existingOwner = await userModel.findOne({ role: Role.OWNER }).lean();
    if (existingOwner) {
      console.error('An OWNER account already exists. Aborting bootstrap to prevent duplicates.');
      process.exitCode = 1;
      return;
    }

    const fullName = process.env.OWNER_NAME?.trim() || (await prompt('Owner full name: '));
    const email = (process.env.OWNER_EMAIL?.trim() || (await prompt('Owner email: '))).toLowerCase();
    const rawPhone = process.env.OWNER_PHONE?.trim() || (await prompt('Owner phone (e.g. 9876543210): '));
    const password = process.env.OWNER_PASSWORD || (await prompt('Owner password (min 8, A-Z, a-z, 0-9): '));
    const shopName = process.env.SHOP_NAME?.trim() || '';

    if (!fullName || !email || !email.includes('@')) {
      throw new Error('Valid owner name and email are required.');
    }

    const phone = normalizePhone(rawPhone);
    if (!isValidNormalizedPhone(phone)) {
      throw new Error(`Invalid phone number: "${rawPhone}"`);
    }

    if (password.length < 8 || !/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).+$/.test(password)) {
      throw new Error('Password must be at least 8 characters and include uppercase, lowercase, and a number.');
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const owner = await userModel.create({
      fullName,
      email,
      phone,
      passwordHash,
      role: Role.OWNER,
      permissions: [],
      status: UserStatus.ACTIVE,
    });

    const settings = await shopService.getOrCreateDocument();
    if (shopName) {
      settings.shopName = shopName;
      await settings.save();
    }

    console.log(`Owner account bootstrapped successfully: ${owner.fullName} <${owner.email}> (${owner.phone})`);
  } finally {
    await app.close();
  }
}

run().catch((err) => {
  console.error('Owner bootstrap failed:', (err as Error).message);
  process.exit(1);
});
