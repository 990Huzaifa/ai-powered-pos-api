import { BranchMenuImage } from './branch-menu-image.entity';
import { Branch } from './branch.entity';
import { CartItemModifier } from './cart-item-modifier.entity';
import { CartItem } from './cart-item.entity';
import { Cart } from './cart.entity';
import { Conversation } from './conversation.entity';
import { CustomerAddress } from './customer-address.entity';
import { Customer } from './customer.entity';
import { DealItem } from './deal-item.entity';
import { Deal } from './deal.entity';
import { DeliveryRecord } from './delivery-record.entity';
import { DeliveryZone } from './delivery-zone.entity';
import { Rider } from './rider.entity';
import { ItemVariant } from './item-variant.entity';
import { MenuCategory } from './menu-category.entity';
import { MenuItemAlias } from './menu-item-alias.entity';
import { MenuItemModifierGroup } from './menu-item-modifier-group.entity';
import { MenuItem } from './menu-item.entity';
import { MerchantAccount } from './merchant-account.entity';
import { Message } from './message.entity';
import { ModifierGroup } from './modifier-group.entity';
import { Modifier } from './modifier.entity';
import { OrderCounter } from './order-counter.entity';
import { OrderItemModifier } from './order-item-modifier.entity';
import { OrderItem } from './order-item.entity';
import { OrderStatusHistory } from './order-status-history.entity';
import { Order } from './order.entity';
import { FbrInvoice } from './fbr-invoice.entity';
import { FbrSettings } from './fbr-settings.entity';
import { OutboxEvent } from './outbox-event.entity';
import { PaymentEvent } from './payment-event.entity';
import { Payment } from './payment.entity';
import { Permission } from './permission.entity';
import { Refund } from './refund.entity';
import { RestaurantHour } from './restaurant-hour.entity';
import { Restaurant } from './restaurant.entity';
import { Role } from './role.entity';
import { UserBranch } from './user-branch.entity';
import { User } from './user.entity';
import { VendorContact } from './vendor-contact.entity';
import { WebhookEvent } from './webhook-event.entity';
import { WhatsappAccount } from './whatsapp-account.entity';
import { WhatsappTemplate } from './whatsapp-template.entity';
import { Salon } from './salon.entity';
import { SalonBranch } from './salon-branch.entity';
import { SalonUserBranch } from './salon-user-branch.entity';
import { SalonCustomer } from './salon-customer.entity';
import { SalonServiceCategory } from './salon-service-category.entity';
import { SalonService } from './salon-service.entity';
import { SalonAppointment } from './salon-appointment.entity';
import { SalonAppointmentItem } from './salon-appointment-item.entity';
import { SalonAppointmentCounter } from './salon-appointment-counter.entity';
import { SalonPayment } from './salon-payment.entity';
import { SalonDeal } from './salon-deal.entity';
import { SalonDealItem } from './salon-deal-item.entity';
import { SalonWhatsappAccount } from './salon-whatsapp-account.entity';
import { SalonConversation } from './salon-conversation.entity';
import { SalonMessage } from './salon-message.entity';

export const commonEntities = [Permission, Role, User];

export const restaurantEntities = [
    Restaurant,
    Branch,
    BranchMenuImage,
    UserBranch,
    RestaurantHour,
    WhatsappAccount,
    WhatsappTemplate,
    VendorContact,
    MenuCategory,
    MenuItem,
    ItemVariant,
    MenuItemAlias,
    ModifierGroup,
    Modifier,
    MenuItemModifierGroup,
    Deal,
    DealItem,
    Customer,
    CustomerAddress,
    Conversation,
    Message,
    DeliveryZone,
    Rider,
    Cart,
    CartItem,
    CartItemModifier,
    OrderCounter,
    Order,
    OrderItem,
    OrderItemModifier,
    OrderStatusHistory,
    DeliveryRecord,
    MerchantAccount,
    Payment,
    PaymentEvent,
    Refund,
    FbrSettings,
    FbrInvoice,
    WebhookEvent,
    OutboxEvent,
];

export const salonEntities = [
    Salon,
    SalonBranch,
    SalonUserBranch,
    SalonCustomer,
    SalonServiceCategory,
    SalonService,
    SalonAppointment,
    SalonAppointmentItem,
    SalonAppointmentCounter,
    SalonPayment,
    SalonDeal,
    SalonDealItem,
    SalonWhatsappAccount,
    SalonConversation,
    SalonMessage,
    WebhookEvent,
    OutboxEvent,
];
export const clinicEntities: typeof salonEntities = [];

export const tenantEntities = [...commonEntities, ...restaurantEntities];
