import { Global, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ShopSettings, ShopSettingsSchema } from './schemas/shop-settings.schema';
import { ShopService } from './shop.service';
import { ShopController } from './shop.controller';

@Global()
@Module({
  imports: [MongooseModule.forFeature([{ name: ShopSettings.name, schema: ShopSettingsSchema }])],
  controllers: [ShopController],
  providers: [ShopService],
  exports: [ShopService, MongooseModule],
})
export class ShopModule {}
