import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { UserRole } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import { ProductsService } from './products.service';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';

class ExtraUnitDto {
  @IsString()
  @IsNotEmpty()
  unitName!: string;

  @IsString()
  @IsNotEmpty()
  barcode!: string;

  @IsNumber()
  @Min(1)
  conversionQty!: number;

  @IsNumber()
  @Min(0)
  sellPrice!: number;
}

class CreateProductDto {
  @IsString()
  @IsNotEmpty()
  categoryId!: string;

  @IsString()
  @IsNotEmpty()
  sku!: string;

  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsString()
  @IsNotEmpty()
  baseUnitName!: string;

  @IsString()
  @IsNotEmpty()
  baseBarcode!: string;

  @IsOptional()
  @IsBoolean()
  isWeighted?: boolean;

  @IsNumber()
  @Min(0)
  costPrice!: number;

  @IsNumber()
  @Min(0)
  sellPrice!: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  minStock?: number;

  @IsOptional()
  @IsBoolean()
  trackExpiry?: boolean;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ExtraUnitDto)
  extraUnits?: ExtraUnitDto[];

  @IsOptional()
  @IsNumber()
  @Min(2)
  wholesaleMinQty?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  wholesalePrice?: number;
}

class UpdateProductPriceDto {
  @IsNumber()
  @Min(0)
  sellPrice!: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  minStock?: number;
}

@UseGuards(AuthGuard('jwt'), RolesGuard)
@Controller('products')
export class ProductsController {
  constructor(private productsService: ProductsService) {}

  @Get('categories')
  async listCategories() {
    const data = await this.productsService.listCategories();
    return { success: true, data };
  }

  @Get()
  async findAll(
    @CurrentUser() user: AuthUser,
    @Query('q') q?: string,
    @Query('category_id') categoryId?: string,
    @Query('low_stock') lowStock?: string,
  ) {
    const data = await this.productsService.findAll(
      {
        q,
        categoryId,
        lowStock: lowStock === 'true',
      },
      user?.role === UserRole.CASHIER,
    );
    return { success: true, data };
  }

  @Get('catalog-sync')
  async catalogSync(@CurrentUser() user: AuthUser, @Query('updated_since') updatedSince?: string) {
    const data = await this.productsService.getCatalogSync(updatedSince, user?.role === UserRole.CASHIER);
    return { success: true, data };
  }

  @Get('barcode/:barcode')
  async findByBarcode(@CurrentUser() user: AuthUser, @Param('barcode') barcode: string) {
    const data = await this.productsService.findByBarcode(barcode, user?.role === UserRole.CASHIER);
    return { success: true, data };
  }

  @Roles(UserRole.SUPERVISOR, UserRole.OWNER)
  @Post()
  async create(@CurrentUser() user: AuthUser, @Body() dto: CreateProductDto) {
    const data = await this.productsService.create(user, dto);
    return { success: true, message: 'Produk berhasil ditambahkan', data };
  }

  @Roles(UserRole.SUPERVISOR, UserRole.OWNER)
  @Patch(':id')
  async update(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateProductPriceDto,
  ) {
    const data = await this.productsService.updatePrice(user, id, dto.sellPrice, dto.minStock);
    return { success: true, message: 'Produk berhasil diperbarui', data };
  }
}
