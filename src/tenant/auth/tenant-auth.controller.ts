import {
    Body,
    Controller,
    Get,
    HttpCode,
    Post,
    Req,
    UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { DataSource } from 'typeorm';
import { TenantJwtAuthGuard } from 'src/auth/tenant-jwt-auth.guard';
import { TenantPermissionGuard } from 'src/auth/tenant-permission.guard';
import { TenantJwtGuard } from 'src/common/guards/tenant-jwt.guard';
import { TenantConnectionGuard } from 'src/common/guards/tenant-connection.guard';
import { TenantConnection } from 'src/common/tenant/tenant-connection.decorator';
import { TenantAuthService, TenantClaims } from './tenant-auth.service';
import { SwitchBranchDto, TenantSigninDto } from './dto/tenant-signin.dto';

@Controller('tenant')
export class TenantAuthController {
    constructor(private readonly service: TenantAuthService) {}

    @Post('auth/signin')
    @HttpCode(200)
    signin(@Body() dto: TenantSigninDto, @Req() req: Request) {
        return this.service.signin(
            dto.email,
            dto.password,
            dto.tenantCode,
            dto.branchId,
            this.subdomainFromRequest(req),
        );
    }

    private subdomainFromRequest(req: Request): string | null {
        const originHost = this.hostnameFromUrl(req.headers.origin);
        const refererHost = this.hostnameFromUrl(req.headers.referer);
        const requestHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
            .split(',')[0]
            .trim()
            .split(':')[0]
            .toLowerCase();

        return (
            this.extractTenantName(originHost) ||
            this.extractTenantName(refererHost) ||
            this.extractTenantName(requestHost)
        );
    }

    private hostnameFromUrl(value?: string | string[]): string | null {
        const raw = Array.isArray(value) ? value[0] : value;
        if (!raw) return null;
        try {
            return new URL(raw).hostname.toLowerCase();
        } catch {
            return null;
        }
    }

    private extractTenantName(host?: string | null): string | null {
        if (!host) return null;

        if (host.endsWith('.localhost')) {
            return this.cleanSubdomain(host.split('.')[0]);
        }

        const domain = (process.env.DOMAIN || '').toLowerCase();
        if (domain && host.endsWith(`.${domain}`)) {
            const sub = host.slice(0, -(domain.length + 1));
            return this.cleanSubdomain(sub.split('.')[0]);
        }

        const parts = host.split('.');
        if (parts.length >= 4) {
            return this.cleanSubdomain(parts[0]);
        }

        return null;
    }

    private cleanSubdomain(value?: string | null): string | null {
        const sub = (value || '').trim().toLowerCase();
        if (!sub || ['www', 'platform', 'api', 'pos', 'pos-api'].includes(sub)) {
            return null;
        }
        return sub;
    }

    @UseGuards(
        TenantJwtAuthGuard,
        TenantJwtGuard,
        TenantConnectionGuard,
        TenantPermissionGuard,
    )
    @Get('me')
    me(@Req() req: Request, @TenantConnection() db: DataSource) {
        return this.service.me(db, req.user as TenantClaims);
    }

    @UseGuards(TenantJwtAuthGuard, TenantJwtGuard, TenantConnectionGuard)
    @Post('auth/switch-branch')
    @HttpCode(200)
    switchBranch(
        @Req() req: Request,
        @TenantConnection() db: DataSource,
        @Body() dto: SwitchBranchDto,
    ) {
        return this.service.switchBranch(db, req.user as TenantClaims, dto.branchId);
    }

    @UseGuards(
        TenantJwtAuthGuard,
        TenantJwtGuard,
        TenantConnectionGuard,
        TenantPermissionGuard,
    )
    @Post('pusher/auth')
    @HttpCode(200)
    pusherAuth(@Req() req: Request) {
        const { userId, tenantId } = req.user as TenantClaims;
        const body = req.body as { socket_id?: string; channel_name?: string };
        return this.service.authorizePusher(
            userId,
            tenantId,
            body.socket_id ?? '',
            body.channel_name ?? '',
        );
    }
}
