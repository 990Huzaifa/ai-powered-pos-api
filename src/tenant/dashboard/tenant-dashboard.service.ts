import { Injectable } from '@nestjs/common';
import { DataSource, In, MoreThanOrEqual } from 'typeorm';
import { ConversationState, OrderStatus } from 'src/tenant-db/enums';
import { Conversation } from 'src/tenant-db/entities/conversation.entity';
import { Customer } from 'src/tenant-db/entities/customer.entity';
import { MenuItem } from 'src/tenant-db/entities/menu-item.entity';
import { Order } from 'src/tenant-db/entities/order.entity';
import { BranchScope, scopeBranchIds } from '../branches/branch-access';
import { isSalonDb } from '../salon/salon-db';
import { SalonCatalogService } from '../salon/salon.service';

@Injectable()
export class TenantDashboardService {
    constructor(private readonly salon: SalonCatalogService) {}

    async stats(db: DataSource, scope: BranchScope, requestedBranch?: string) {
        if (isSalonDb(db)) {
            return this.salon.dashboard(db, scope.access, scope.branch);
        }
        const branchIds = scopeBranchIds(scope.branch, scope.access, requestedBranch);
        const branchWhere = branchIds ? { branch: { id: In(branchIds) } } : {};
        const accountWhere = branchIds
            ? { whatsappAccount: { branch: { id: In(branchIds) } } }
            : {};
        const start = new Date();
        start.setHours(0, 0, 0, 0);

        const orders = db.getRepository(Order);
        const today = MoreThanOrEqual(start);

        const [
            ordersToday,
            ordersPending,
            revenue,
            customersTotal,
            menuItemsActive,
            openConversations,
        ] = await Promise.all([
            orders.count({ where: { ...branchWhere, createdAt: today } }),
            orders.count({
                where: {
                    ...branchWhere,
                    status: In([
                        OrderStatus.PENDING_PAYMENT,
                        OrderStatus.PLACED,
                        OrderStatus.ACCEPTED,
                        OrderStatus.PREPARING,
                    ]),
                },
            }),
            orders
                .createQueryBuilder('o')
                .select('COALESCE(SUM(o.total), 0)', 'sum')
                .where('o.createdAt >= :start', { start })
                .andWhere(branchIds ? 'o."branchId" IN (:...branchIds)' : '1=1', {
                    branchIds: branchIds?.length ? branchIds : [null],
                })
                .andWhere('o.status NOT IN (:...excluded)', {
                    excluded: [
                        OrderStatus.PENDING_PAYMENT,
                        OrderStatus.REJECTED,
                        OrderStatus.CANCELLED,
                        OrderStatus.EXPIRED,
                    ],
                })
                .getRawOne<{ sum: string }>(),
            db.getRepository(Customer).count(),
            db.getRepository(MenuItem).count({ where: { active: true } }),
            db.getRepository(Conversation).count({
                where: [
                    { ...accountWhere, state: ConversationState.HUMAN_HANDOVER },
                    { ...accountWhere, botPaused: true },
                ],
            }),
        ]);

        return {
            ordersToday,
            ordersPending,
            revenueToday: String(revenue?.sum ?? '0'),
            customersTotal,
            menuItemsActive,
            openConversations,
        };
    }
}
