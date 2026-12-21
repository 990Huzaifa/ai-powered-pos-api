import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { CommonModule } from '../common/common.module';
import { Tenant } from '../master-db/entities/tenant.entity';
import { TenantDbConfig } from '../master-db/entities/tenant-db-config.entity';
import { TenantRuntimeModule } from '../tenant-db/tenant-runtime.module';
import { WhatsappModule } from '../whatsapp/whatsapp.module';
import { TenantAuthController } from './auth/tenant-auth.controller';
import { TenantAuthService } from './auth/tenant-auth.service';
import { BranchesController } from './branches/branches.controller';
import { BranchesService } from './branches/branches.service';
import { ConversationsController } from './conversations/conversations.controller';
import { ConversationsService } from './conversations/conversations.service';
import { CustomersController } from './customers/customers.controller';
import { CustomersService } from './customers/customers.service';
import { TenantDashboardController } from './dashboard/tenant-dashboard.controller';
import { TenantDashboardService } from './dashboard/tenant-dashboard.service';
import { DeliveryController } from './delivery/delivery.controller';
import { DeliveryService } from './delivery/delivery.service';
import { RidersController } from './riders/riders.controller';
import { RidersService } from './riders/riders.service';
import { MenuController } from './menu/menu.controller';
import { MenuService } from './menu/menu.service';
import { OrdersController } from './orders/orders.controller';
import { OrdersService } from './orders/orders.service';
import { PaymentsController } from './payments/payments.controller';
import { PaymentsService } from './payments/payments.service';
import { RestaurantsController } from './restaurants/restaurants.controller';
import { RestaurantsService } from './restaurants/restaurants.service';
import { StaffController } from './staff/staff.controller';
import { StaffService } from './staff/staff.service';
import { WhatsappAccountsController } from './whatsapp/whatsapp-accounts.controller';
import { WhatsappAccountsService } from './whatsapp/whatsapp-accounts.service';

@Module({
    imports: [
        AuthModule,
        CommonModule,
        TenantRuntimeModule,
        WhatsappModule,
        TypeOrmModule.forFeature([Tenant, TenantDbConfig]),
    ],
    controllers: [
        TenantAuthController,
        TenantDashboardController,
        RestaurantsController,
        BranchesController,
        MenuController,
        OrdersController,
        CustomersController,
        StaffController,
        DeliveryController,
        RidersController,
        PaymentsController,
        ConversationsController,
        WhatsappAccountsController,
    ],
    providers: [
        TenantAuthService,
        TenantDashboardService,
        RestaurantsService,
        BranchesService,
        MenuService,
        OrdersService,
        CustomersService,
        StaffService,
        DeliveryService,
        RidersService,
        PaymentsService,
        ConversationsService,
        WhatsappAccountsService,
    ],
    exports: [TenantRuntimeModule],
})
export class TenantModule {}
