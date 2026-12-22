import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { CategoryType, Permission, Role } from '@barber-pos/shared';
import { Roles } from '../common/decorators/roles.decorator';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { CurrentUser, RequestUser } from '../common/decorators/current-user.decorator';
import { CategoriesService } from './categories.service';
import {
  CategoryTypeQueryDto,
  CreateCategoryDto,
  ListCategoriesQueryDto,
  UpdateCategoryDto,
} from './dto/category.dto';

@ApiTags('Categories')
@ApiBearerAuth()
@Controller('categories')
export class CategoriesController {
  constructor(private readonly categoriesService: CategoriesService) {}

  @Get()
  @RequirePermissions(Permission.VIEW_PRODUCTS)
  @ApiOperation({ summary: 'List product or service categories with item counts' })
  findAll(@Query() query: ListCategoriesQueryDto) {
    return this.categoriesService.findAll(query);
  }

  @Post()
  @Roles(Role.OWNER)
  @ApiOperation({ summary: 'Create a product or service category (Owner only)' })
  create(@Body() dto: CreateCategoryDto, @CurrentUser() actor: RequestUser, @Req() req: Request) {
    return this.categoriesService.create(dto, actor, req.ip);
  }

  @Patch(':id')
  @Roles(Role.OWNER)
  @ApiOperation({ summary: 'Update a category (Owner only)' })
  update(
    @Param('id') id: string,
    @Body() dto: UpdateCategoryDto,
    @CurrentUser() actor: RequestUser,
    @Req() req: Request,
  ) {
    return this.categoriesService.update(id, dto, actor, req.ip);
  }

  @Delete(':id')
  @Roles(Role.OWNER)
  @ApiOperation({ summary: 'Delete an unused category (Owner only)' })
  remove(
    @Param('id') id: string,
    @Query() query: CategoryTypeQueryDto,
    @CurrentUser() actor: RequestUser,
    @Req() req: Request,
  ) {
    return this.categoriesService.remove(id, query.type ?? CategoryType.PRODUCT, actor, req.ip);
  }
}
