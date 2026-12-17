import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { CashDrawerLogType, UserRole } from '@prisma/client';
import { IsEnum, IsNumber, IsObject, IsOptional, IsString, Min } from 'class-validator';
import { ShiftsService } from './shifts.service';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';

class OpenShiftDto {
  @IsNumber()
  @Min(0)
  openingCash!: number;

  @IsOptional()
  @IsString()
  approvalToken?: string;

  @IsOptional()
  @IsString()
  reason?: string;
}

class CashLogDto {
  @IsEnum(CashDrawerLogType)
  type!: CashDrawerLogType;

  @IsOptional()
  @IsNumber()
  @Min(0)
  amount?: number;

  @IsString()
  reason!: string;

  @IsOptional()
  @IsString()
  approvalToken?: string;
}

class CloseShiftDto {
  @IsNumber()
  @Min(0)
  actualCash!: number;

  @IsOptional()
  @IsObject()
  cashDenominations?: Record<string, number>;

  @IsOptional()
  @IsString()
  notes?: string;
}

@UseGuards(AuthGuard('jwt'), RolesGuard)
@Controller('shifts')
export class ShiftsController {
  constructor(private shiftsService: ShiftsService) {}

  @Get('current')
  async current(@CurrentUser() user: AuthUser) {
    const [shift, standardOpeningCash] = await Promise.all([
      this.shiftsService.getCurrentShift(user.id),
      this.shiftsService.getStandardOpeningCash(),
    ]);
    return { success: true, data: shift, meta: { standardOpeningCash } };
  }

  @Post('open')
  async open(@CurrentUser() user: AuthUser, @Body() dto: OpenShiftDto) {
    const data = await this.shiftsService.openShift(
      user,
      dto.openingCash,
      dto.approvalToken,
      dto.reason,
    );
    return { success: true, message: 'Shift berhasil dibuka', data };
  }

  @Post(':id/cash-log')
  async cashLog(@Param('id') id: string, @CurrentUser() user: AuthUser, @Body() dto: CashLogDto) {
    const data = await this.shiftsService.addCashLog(id, user, dto);
    return { success: true, message: 'Log kas laci tercatat', data };
  }

  @Post(':id/close')
  async close(@Param('id') id: string, @CurrentUser() user: AuthUser, @Body() dto: CloseShiftDto) {
    const data = await this.shiftsService.closeShift(id, user, dto);
    return { success: true, message: 'Shift berhasil ditutup', data };
  }

  @Roles(UserRole.SUPERVISOR, UserRole.OWNER)
  @Get()
  async findAll() {
    const data = await this.shiftsService.findAll();
    return { success: true, data };
  }
}
