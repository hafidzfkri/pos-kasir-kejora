import { Body, Controller, ForbiddenException, Get, Param, Post, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { PaymentMethod, RefundMethod, ReturnItemCondition } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import { TransactionsService } from './transactions.service';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';

class CartItemDto {
  @IsString()
  @IsNotEmpty()
  unitId!: string;

  @IsNumber()
  @Min(0.001)
  qty!: number;
}

class CreateTransactionDto {
  @IsOptional()
  @IsString()
  clientTxId?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CartItemDto)
  items!: CartItemDto[];

  @IsEnum(PaymentMethod)
  paymentMethod!: PaymentMethod;

  @IsOptional()
  @IsNumber()
  @Min(0)
  cashReceived?: number;

  @IsOptional()
  @IsString()
  customerPhone?: string;

  @IsOptional()
  @IsBoolean()
  isOfflineSynced?: boolean;
}

class VoidTransactionDto {
  @IsString()
  @IsNotEmpty()
  approvalToken!: string;

  @IsString()
  @IsNotEmpty()
  reason!: string;
}

class ReturnItemDto {
  @IsString()
  @IsNotEmpty()
  transactionItemId!: string;

  @IsNumber()
  @Min(0.001)
  qtyReturned!: number;

  @IsEnum(ReturnItemCondition)
  condition!: ReturnItemCondition;
}

class ReturnTransactionDto {
  @IsString()
  @IsNotEmpty()
  approvalToken!: string;

  @IsEnum(RefundMethod)
  refundMethod!: RefundMethod;

  @IsString()
  @IsNotEmpty()
  reason!: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ReturnItemDto)
  items!: ReturnItemDto[];
}

class SyncOfflineDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateTransactionDto)
  transactions!: CreateTransactionDto[];
}

@UseGuards(AuthGuard('jwt'))
@Controller('transactions')
export class TransactionsController {
  constructor(private transactionsService: TransactionsService) {}

  @Post()
  async create(@CurrentUser() user: AuthUser, @Body() dto: CreateTransactionDto) {
    const data = await this.transactionsService.create(user, dto);
    return { success: true, message: 'Transaksi berhasil diproses', data };
  }

  @Get()
  async findRecent(@CurrentUser() user: AuthUser) {
    const data = await this.transactionsService.findRecent(user);
    return { success: true, data };
  }

  @Post(':id/simulate-qris-pay')
  async simulateQrisPay(@Param('id') id: string) {
    if (process.env.PAYMENT_PROVIDER && process.env.PAYMENT_PROVIDER !== 'simulator') {
      throw new ForbiddenException('Simulator QRIS dinonaktifkan pada mode production.');
    }
    const data = await this.transactionsService.simulateQrisPaid(id);
    return { success: true, message: 'Simulasi pembayaran QRIS lunas berhasil', data };
  }

  @Post(':id/cancel-pending')
  async cancelPending(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    const data = await this.transactionsService.cancelPendingTransaction(id, user);
    return { success: true, message: 'Pembayaran QRIS dibatalkan & stok dikembalikan', data };
  }

  @Post(':id/void')
  async voidTx(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: VoidTransactionDto,
  ) {
    const data = await this.transactionsService.voidTransaction(id, user, dto);
    return { success: true, message: 'Transaksi berhasil di-void', data };
  }

  @Post(':id/return')
  async returnTx(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: ReturnTransactionDto,
  ) {
    const data = await this.transactionsService.returnTransaction(id, user, dto);
    return { success: true, message: 'Retur penjualan berhasil diproses', data };
  }

  @Post('sync')
  async syncOffline(@CurrentUser() user: AuthUser, @Body() dto: SyncOfflineDto) {
    const data = await this.transactionsService.syncOfflineTransactions(user, dto.transactions);
    return { success: true, message: 'Sinkronisasi transaksi offline selesai', data };
  }
}
