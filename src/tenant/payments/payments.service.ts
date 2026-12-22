import { randomUUID } from 'crypto';
import {
    BadRequestException,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import { DataSource, FindOptionsWhere, In, Not } from 'typeorm';
import { S3Service } from 'src/common/s3/s3.service';
import { Payment } from 'src/tenant-db/entities/payment.entity';
import { Refund } from 'src/tenant-db/entities/refund.entity';
import { PaymentStatus, RefundStatus } from 'src/tenant-db/enums';
import {
    assertBranchAllowed,
    BranchAccess,
    BranchScope,
    scopeBranchIds,
} from '../branches/branch-access';
import { CreateRefundDto, PaymentQueryDto } from './dto/payments.dto';
import { FbrService } from 'src/fbr/fbr.service';

@Injectable()
export class PaymentsService {
    constructor(
        private readonly s3: S3Service,
        private readonly fbr: FbrService,
    ) {}

    async list(db: DataSource, q: PaymentQueryDto, scope: BranchScope) {
        const where: FindOptionsWhere<Payment> = {};
        const branchIds = scopeBranchIds(scope.branch, scope.access, q.branchId);
        where.order = {
            ...(q.orderId ? { id: q.orderId } : {}),
            ...(branchIds ? { branch: { id: In(branchIds) } } : {}),
        };
        if (q.status) where.status = q.status;
        const rows = await db.getRepository(Payment).find({
            where,
            relations: ['order'],
            order: { createdAt: 'DESC' },
            take: 100,
        });
        return Promise.all(rows.map((row) => this.withProof(row)));
    }

    async get(db: DataSource, id: string, access: BranchAccess) {
        const payment = await db.getRepository(Payment).findOne({
            where: { id },
            relations: ['order', 'order.branch'],
        });
        if (!payment) throw new NotFoundException('Payment not found');
        assertBranchAllowed(access, payment.order?.branch?.id);
        const refunds = await db.getRepository(Refund).find({
            where: { payment: { id } },
            order: { createdAt: 'DESC' },
        });
        return { ...(await this.withProof(payment)), refunds };
    }

    private async withProof(payment: Payment) {
        return {
            ...payment,
            proofUrl: payment.proofKey
                ? await this.s3.getPresignedGetObjectUrl(payment.proofKey, 60 * 60)
                : null,
        };
    }

    async createRefund(
        db: DataSource,
        id: string,
        dto: CreateRefundDto,
        access: BranchAccess,
        tenantId?: string,
    ) {
        const owner = await db.getRepository(Payment).findOne({
            where: { id },
            relations: ['order', 'order.branch'],
        });
        if (!owner) throw new NotFoundException('Payment not found');
        assertBranchAllowed(access, owner.order?.branch?.id);

        const result = await db.transaction(async (manager) => {
            const payment = await manager.getRepository(Payment).findOne({
                where: { id },
                lock: { mode: 'pessimistic_write' },
            });
            if (!payment) throw new NotFoundException('Payment not found');
            if (
                payment.status !== PaymentStatus.PAID &&
                payment.status !== PaymentStatus.PARTIALLY_REFUNDED
            ) {
                throw new BadRequestException('Only paid payments can be refunded');
            }

            const amount = BigInt(dto.amount);
            if (amount <= 0n) throw new BadRequestException('Amount must be positive');

            const refunds = manager.getRepository(Refund);
            const existing = await refunds.find({
                where: { payment: { id }, status: Not(RefundStatus.FAILED) },
            });
            const refunded = existing.reduce((sum, r) => sum + BigInt(r.amount), 0n);
            if (refunded + amount > BigInt(payment.amount)) {
                throw new BadRequestException('Refund exceeds payment amount');
            }

            const saved = await refunds.save(
                refunds.create({
                    payment,
                    amount: dto.amount,
                    reason: dto.reason.trim(),
                    status: RefundStatus.PENDING,
                    idempotencyKey: randomUUID(),
                }),
            );
            return { saved, orderId: owner.order.id, full: refunded + amount >= BigInt(payment.amount) };
        });
        if (result.full) {
            void this.fbr.maybeSubmitDebitNote(db, tenantId, result.orderId, dto.reason.trim());
        }
        return result.saved;
    }
}
