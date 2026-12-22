import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import mongoose from 'mongoose';

/**
 * Serverless-safe MongoDB connection cache.
 * Reuses active mongoose connections across warm Vercel invocations so we never
 * open a new connection per request.
 */
declare global {
  // eslint-disable-next-line no-var
  var __barberPosMongoReady: boolean | undefined;
}

@Module({
  imports: [
    MongooseModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const uri = process.env.MONGODB_URI || configService.getOrThrow<string>('MONGODB_URI');
        const isProd = configService.get<string>('NODE_ENV') === 'production';

        if (!global.__barberPosMongoReady) {
          mongoose.set('strictQuery', true);
          global.__barberPosMongoReady = true;
        }

        return {
          uri,
          maxPoolSize: 10,
          minPoolSize: 0,
          serverSelectionTimeoutMS: 8000,
          socketTimeoutMS: 45000,
          autoIndex: !isProd,
          bufferCommands: false,
        };
      },
    }),
  ],
  exports: [MongooseModule],
})
export class DatabaseModule {}
