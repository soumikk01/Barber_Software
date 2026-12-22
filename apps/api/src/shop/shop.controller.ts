import { Body, Controller, Get, Patch, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { Role } from '@barber-pos/shared';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser, RequestUser } from '../common/decorators/current-user.decorator';
import { ShopService } from './shop.service';
import { UpdateShopSettingsDto } from './dto/shop-settings.dto';

@ApiTags('Settings')
@ApiBearerAuth()
@Controller('settings')
export class ShopController {
  constructor(private readonly shopService: ShopService) {}

  @Get()
  @ApiOperation({ summary: 'Get shop, invoice, tax, and business settings' })
  getSettings() {
    return this.shopService.getSettings();
  }

  @Patch()
  @Roles(Role.OWNER)
  @ApiOperation({ summary: 'Update shop settings (Owner only)' })
  updateSettings(
    @Body() dto: UpdateShopSettingsDto,
    @CurrentUser() actor: RequestUser,
    @Req() req: Request,
  ) {
    return this.shopService.updateSettings(dto, actor, req.ip);
  }
}
