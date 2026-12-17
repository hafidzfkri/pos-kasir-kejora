import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { UserRole } from '@prisma/client';
import { IsNotEmpty, IsNumber, IsOptional, IsString, Min } from 'class-validator';
import { InventoryService } from './inventory.service';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';

class StockInBody {
  @IsString()
  @IsNotEmpty()
  productId!: string;

  @IsString()
  @IsNotEmpty()
  unitId!: string;

  @IsNumber()
  @Min(0.001)
  qty!: number;

  @IsNumber()
  @Min(0)
  costPricePerUnit!: number;

  @IsOptional()
  @IsString()
  batchCode?: string;

  @IsOptional()
  @IsString()
  expiredDate?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

class OpnameBody {
  @IsString()
  @IsNotEmpty()
  productId!: string;

  @IsNumber()
  @Min(0)
  physicalQty!: number;

  @IsString()
  @IsNotEmpty()
  reason!: string;
}

class WriteOffBody {
  @IsString()
  @IsNotEmpty()
  reason!: string;
}

@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles(UserRole.SUPERVISOR, UserRole.OWNER)
@Controller('inventory')
export class InventoryController {
  constructor(private inventoryService: InventoryService) {}

  @Post('stock-in')
  async stockIn(@CurrentUser() user: AuthUser, @Body() dto: StockInBody) {
    const data = await this.inventoryService.stockIn(user, dto);
    return { success: true, message: 'Stock-In berhasil dicatat & HPP diperbarui', data };
  }

  @Get('batches')
  async batches() {
    const data = await this.inventoryService.listBatches();
    return { success: true, data };
  }

  @Post('opname')
  async opname(@CurrentUser() user: AuthUser, @Body() dto: OpnameBody) {
    const data = await this.inventoryService.stockOpname(user, dto);
    return { success: true, message: 'Stok Opname berhasil disimpan', data };
  }

  @Post('batches/:id/write-off')
  async writeOff(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: WriteOffBody,
  ) {
    const data = await this.inventoryService.writeOffBatch(user, id, dto.reason);
    return { success: true, message: 'Batch kadaluarsa/rusak berhasil di-write-off', data };
  }

  @Get('movements')
  async movements(@Query('product_id') productId?: string) {
    const data = await this.inventoryService.listMovements(productId);
    return { success: true, data };
  }
}
