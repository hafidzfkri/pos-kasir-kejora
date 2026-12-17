import {
  Injectable,
  UnauthorizedException,
  ForbiddenException,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { UserRole } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser } from '../common/decorators/current-user.decorator';

interface PinAttempt {
  count: number;
  lockedUntil: number;
}

@Injectable()
export class AuthService {
  // In-memory rate-limit fallback (Redis-ready in production)
  private pinAttempts = new Map<string, PinAttempt>();

  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
  ) {}

  async login(username: string, password: string) {
    const user = await this.prisma.user.findUnique({ where: { username } });
    if (!user || !user.isActive) {
      throw new UnauthorizedException('Username atau password salah.');
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedException('Username atau password salah.');
    }

    const payload = { sub: user.id, username: user.username, role: user.role };
    const accessToken = this.jwtService.sign(payload, { expiresIn: '12h' });

    const activeShift = await this.prisma.shift.findFirst({
      where: { cashierId: user.id, status: 'OPEN' },
      orderBy: { openedAt: 'desc' },
    });

    return {
      accessToken,
      user: {
        id: user.id,
        name: user.name,
        username: user.username,
        role: user.role,
      },
      activeShift,
    };
  }

  async getMe(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, username: true, role: true, phone: true },
    });
    const activeShift = await this.prisma.shift.findFirst({
      where: { cashierId: userId, status: 'OPEN' },
      orderBy: { openedAt: 'desc' },
    });
    return { user, activeShift };
  }

  async verifySupervisorPin(actor: AuthUser, pin: string, action: string, ip?: string) {
    const now = Date.now();
    const attempt = this.pinAttempts.get(actor.id);
    if (attempt && attempt.lockedUntil > now) {
      const waitSec = Math.ceil((attempt.lockedUntil - now) / 1000);
      throw new HttpException(
        `Terlalu banyak percobaan PIN salah. Coba lagi dalam ${waitSec} detik.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const approvers = await this.prisma.user.findMany({
      where: {
        role: { in: [UserRole.SUPERVISOR, UserRole.OWNER] },
        isActive: true,
        pinHash: { not: null },
      },
    });

    let matchedApprover: (typeof approvers)[number] | null = null;
    for (const candidate of approvers) {
      if (candidate.pinHash && (await bcrypt.compare(pin, candidate.pinHash))) {
        matchedApprover = candidate;
        break;
      }
    }

    if (!matchedApprover) {
      const nextCount = (attempt?.count || 0) + 1;
      const lockedUntil = nextCount >= 3 ? now + 5 * 60 * 1000 : 0;
      this.pinAttempts.set(actor.id, { count: nextCount >= 3 ? 0 : nextCount, lockedUntil });

      await this.prisma.auditLog.create({
        data: {
          actorId: actor.id,
          action: 'PIN_VERIFY_FAILED',
          entityType: 'auth',
          reason: `Percobaan PIN gagal untuk aksi ${action}`,
          ipAddress: ip,
        },
      });

      throw new ForbiddenException('PIN Supervisor tidak valid.');
    }

    this.pinAttempts.delete(actor.id);

    const approvalToken = this.jwtService.sign(
      {
        type: 'PIN_APPROVAL',
        approverId: matchedApprover.id,
        approverName: matchedApprover.name,
        action,
      },
      {
        secret: process.env.PIN_TOKEN_SECRET || 'kejora-dev-pin-approval-secret-2026',
        expiresIn: '60s',
      },
    );

    return {
      approvalToken,
      approverName: matchedApprover.name,
      expiresInSeconds: 60,
    };
  }

  verifyApprovalToken(token: string, expectedAction: string): { approverId: string; approverName: string } {
    try {
      const decoded = this.jwtService.verify(token, {
        secret: process.env.PIN_TOKEN_SECRET || 'kejora-dev-pin-approval-secret-2026',
      });
      if (decoded.type !== 'PIN_APPROVAL' || decoded.action !== expectedAction) {
        throw new ForbiddenException('Token otorisasi PIN tidak sesuai aksi.');
      }
      return { approverId: decoded.approverId, approverName: decoded.approverName };
    } catch {
      throw new ForbiddenException('Token otorisasi PIN tidak valid atau kedaluwarsa.');
    }
  }
}
