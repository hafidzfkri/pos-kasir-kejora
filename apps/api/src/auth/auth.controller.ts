import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { IsNotEmpty, IsString, Length } from 'class-validator';
import { Request } from 'express';
import { AuthService } from './auth.service';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';

class LoginDto {
  @IsString()
  @IsNotEmpty()
  username!: string;

  @IsString()
  @IsNotEmpty()
  password!: string;
}

class VerifyPinDto {
  @IsString()
  @Length(6, 6)
  pin!: string;

  @IsString()
  @IsNotEmpty()
  action!: string;
}

@Controller('auth')
export class AuthController {
  constructor(private authService: AuthService) {}

  @Post('login')
  async login(@Body() dto: LoginDto) {
    const data = await this.authService.login(dto.username, dto.password);
    return { success: true, message: 'Login berhasil', data };
  }

  @UseGuards(AuthGuard('jwt'))
  @Get('me')
  async me(@CurrentUser() user: AuthUser) {
    const data = await this.authService.getMe(user.id);
    return { success: true, data };
  }

  @UseGuards(AuthGuard('jwt'))
  @Post('verify-pin')
  async verifyPin(@CurrentUser() user: AuthUser, @Body() dto: VerifyPinDto, @Req() req: Request) {
    const data = await this.authService.verifySupervisorPin(user, dto.pin, dto.action, req.ip);
    return { success: true, message: 'PIN Supervisor terverifikasi', data };
  }
}
