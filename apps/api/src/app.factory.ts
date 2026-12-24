import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import { json, urlencoded } from 'express';
import helmet from 'helmet';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { TransformInterceptor } from './common/interceptors/transform.interceptor';

const LOCAL_DEV_ORIGIN_RE = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i;

export function configureApp(app: INestApplication): INestApplication {
  const configService = app.get(ConfigService);
  const reflector = app.get(Reflector);

  app.use(helmet());
  app.use(cookieParser());
  app.use(json({ limit: '2mb' }));
  app.use(urlencoded({ extended: true, limit: '2mb' }));

  const nodeEnv = configService.get<string>('NODE_ENV') ?? 'development';
  const frontendOrigins = (
    configService.get<string>('FRONTEND_URL') ?? 'http://localhost:5173,http://localhost:5174'
  )
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  app.enableCors({
    origin: (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
      const normalizedOrigin = origin?.replace(/\/+$/, '');
      // Allow same-origin / server-to-server / curl requests with no Origin header,
      // configured FRONTEND_URL origins, and local loopback dev ports in development.
      if (
        !normalizedOrigin ||
        frontendOrigins.includes(normalizedOrigin) ||
        (nodeEnv === 'development' && LOCAL_DEV_ORIGIN_RE.test(normalizedOrigin))
      ) {
        callback(null, true);
      } else {
        callback(new Error(`CORS origin "${origin}" is not allowed`), false);
      }
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Idempotency-Key'],
  });

  app.setGlobalPrefix('api/v1');

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  app.useGlobalFilters(new AllExceptionsFilter());
  app.useGlobalInterceptors(new TransformInterceptor(reflector));

  const swaggerEnabled = configService.get<boolean>('SWAGGER_ENABLED') ?? true;
  if (swaggerEnabled && configService.get<string>('NODE_ENV') !== 'test') {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('Barber POS API')
      .setDescription('Owner Administration System & Future Employee POS REST API')
      .setVersion('1.0')
      .addBearerAuth()
      .build();
    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('api/docs', app, document);
  }

  return app;
}
