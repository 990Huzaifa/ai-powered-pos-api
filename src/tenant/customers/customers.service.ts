import {
    BadRequestException,
    ConflictException,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import { DataSource, FindOptionsWhere, ILike } from 'typeorm';
import { Cart } from 'src/tenant-db/entities/cart.entity';
import { Conversation } from 'src/tenant-db/entities/conversation.entity';
import { CustomerAddress } from 'src/tenant-db/entities/customer-address.entity';
import { Customer } from 'src/tenant-db/entities/customer.entity';
import { Message } from 'src/tenant-db/entities/message.entity';
import { Order } from 'src/tenant-db/entities/order.entity';
import { WALK_IN_CUSTOMER_WA_ID } from 'src/tenant-db/enums';
import { escapeLike } from '../menu/menu.service';

@Injectable()
export class CustomersService {
    list(db: DataSource, restaurantId?: string, q?: string) {
        const base: FindOptionsWhere<Customer> = {};
        if (restaurantId) base.restaurant = { id: restaurantId };

        const term = q?.trim();
        const like = ILike(`%${escapeLike(term ?? '')}%`);
        const where: FindOptionsWhere<Customer>[] = term
            ? [
                  { ...base, displayName: like },
                  { ...base, phone: like },
                  { ...base, waId: like },
              ]
            : [base];

        return db.getRepository(Customer).find({
            where,
            relations: ['restaurant'],
            order: { lastSeenAt: 'DESC' },
            take: 200,
        });
    }

    async get(db: DataSource, id: string) {
        const customer = await db.getRepository(Customer).findOne({
            where: { id },
            relations: ['restaurant'],
        });
        if (!customer) throw new NotFoundException('Customer not found');

        const [addresses, orders] = await Promise.all([
            db.getRepository(CustomerAddress).find({
                where: { customer: { id } },
                order: { createdAt: 'DESC' },
            }),
            db.getRepository(Order).find({
                where: { customer: { id } },
                order: { createdAt: 'DESC' },
                take: 10,
            }),
        ]);

        return { ...customer, addresses, recentOrders: orders };
    }

    async remove(db: DataSource, id: string) {
        const customer = await db.getRepository(Customer).findOne({ where: { id } });
        if (!customer) throw new NotFoundException('Customer not found');
        if (customer.waId === WALK_IN_CUSTOMER_WA_ID) {
            throw new BadRequestException('Walk-in customer cannot be deleted');
        }

        const orderCount = await db.getRepository(Order).count({
            where: { customer: { id } },
        });
        if (orderCount > 0) {
            throw new ConflictException(
                'Customer has orders and cannot be deleted',
            );
        }

        await db.transaction(async (manager) => {
            const conversations = await manager.getRepository(Conversation).find({
                where: { customer: { id } },
            });
            for (const conversation of conversations) {
                await manager
                    .getRepository(Cart)
                    .delete({ conversation: { id: conversation.id } });
                await manager
                    .getRepository(Message)
                    .delete({ conversation: { id: conversation.id } });
                await manager.getRepository(Conversation).delete({ id: conversation.id });
            }
            await manager.getRepository(CustomerAddress).delete({ customer: { id } });
            await manager.getRepository(Customer).delete({ id });
        });

        return { deleted: true, id };
    }
}
