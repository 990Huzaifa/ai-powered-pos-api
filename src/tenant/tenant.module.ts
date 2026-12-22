import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { CommonModule } from '../common/common.module';
import { Addon } from '../master-db/entities/addon.entity';
import { Plan, PlanLimit } from '../master-db/entities/plan.entity';
import { Subscription, SubscriptionAddon } from '../master-db/entities/subscription.entity';
import { Tenant } from '../master-db/entities/tenant.entity';
import { TenantDbConfig } from '../master-db/entities/tenant-db-config.entity';
import { TenantGeoPolicy } from '../master-db/entities/tenant-geo-policy.entity';
import { TenantModule as TenantModuleEntity } from '../master-db/entities/tenant-modules.entity';
import { TenantProfile } from '../master-db/entities/tenant-profile.entity';
import { TenantSettings } from '../master-db/entities/tenant-settings.entity';
import { TenantTheme } from '../master-db/entities/tenant-themes.entity';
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
import { TenantLimitsController } from './limits/tenant-limits.controller';
import { TenantLimitsService } from './limits/tenant-limits.service';
import { TenantMasterController } from './master/tenant-master.controller';
import { TenantMasterService } from './master/tenant-master.service';
import { SalonController } from './salon/salon.controller';
import { SalonCatalogService } from './salon/salon.service';
import { SalonInboxService } from './salon/salon-inbox.service';
import { FbrModule } from '../fbr/fbr.module';

@Module({
    imports: [
        AuthModule,
        CommonModule,
        TenantRuntimeModule,
        WhatsappModule,
        FbrModule,
        TypeOrmModule.forFeature([
            Tenant,
            TenantDbConfig,
            TenantProfile,
            TenantSettings,
            TenantTheme,
            TenantGeoPolicy,
            TenantModuleEntity,
            Plan,
            PlanLimit,
            Addon,
            Subscription,
            SubscriptionAddon,
        ]),
    ],
    controllers: [
        TenantAuthController,
        TenantLimitsController,
        TenantMasterController,
        SalonController,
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
        TenantLimitsService,
        TenantMasterService,
        SalonCatalogService,
        SalonInboxService,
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
    exports: [TenantRuntimeModule, SalonInboxService],
})
export class TenantModule {}
