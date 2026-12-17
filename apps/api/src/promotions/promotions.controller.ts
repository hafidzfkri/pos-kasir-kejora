import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { PromotionType, UserRole } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import { PromotionsService } from './promotions.service';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';

class CreatePromoDto {
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsEnum(PromotionType)
  type!: PromotionType;

  @IsObject()
  rulesJson!: Record<string, any>;

  @IsOptional()
  @IsNumber()
  priority?: number;

  @IsOptional()
  @IsBoolean()
  isStackable?: boolean;

  @IsOptional()
  @IsBoolean()
  allowOnWholesale?: boolean;

  @IsString()
  startAt!: string;

  @IsString()
  endAt!: string;
}

class EvalItemDto {
  @IsString()
  unitId!: string;

  @IsNumber()
  @Min(0.001)
  qty!: number;
}

class EvaluateCartDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => EvalItemDto)
  items!: EvalItemDto[];
}

@UseGuards(AuthGuard('jwt'), RolesGuard)
@Controller('promotions')
export class PromotionsController {
  constructor(private promotionsService: PromotionsService) {}

  @Get()
  async findAll(@Query('active_only') activeOnly?: string) {
    const data = await this.promotionsService.findAll(activeOnly === 'true');
    return { success: true, data };
  }

  @Roles(UserRole.SUPERVISOR, UserRole.OWNER)
  @Post()
  async create(@Body() dto: CreatePromoDto) {
    const data = await this.promotionsService.create(dto);
    return { success: true, message: 'Promo berhasil dibuat', data };
  }

  @Roles(UserRole.SUPERVISOR, UserRole.OWNER)
  @Patch(':id/toggle')
  async toggle(@Param('id') id: string) {
    const data = await this.promotionsService.toggleActive(id);
    return { success: true, message: 'Status promo diperbarui', data };
  }

  @Post('evaluate-cart')
  async evaluateCart(@Body() dto: EvaluateCartDto) {
    const data = await this.promotionsService.evaluateCart(dto.items);
    return { success: true, data };
  }
}
