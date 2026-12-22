import {
  DbType,
  TenantDbConnectionConfig,
} from '../types/db-connection.types';
import {
  allowedTablesForScope,
  SqlAgentAudience,
  SqlAgentIndustry,
} from '../utils/customer-scope';

export type SqlAgentStatus = 'pending' | 'success' | 'failed';

export interface SqlAgentState {
  question: string;
  businessId?: string | null;
  restaurantId?: string | null;
  salonId?: string | null;
  customerId?: string | null;
  industry?: SqlAgentIndustry | null;
  audience?: SqlAgentAudience | null;
  replyLanguage?: string | null;
  customerMessage?: string | null;
  allowedTables: string[] | null;
  dbConfig: TenantDbConnectionConfig | null;
  dbType: DbType | null;
  schemaText: string | null;
  allTables: string[];
  selectedTables: string[];
  generatedSql: string | null;
  validatedSql: string | null;
  sqlValidationError: string | null;
  rows: Record<string, unknown>[] | null;
  rowCount: number;
  executionError: string | null;
  answer: string | null;
  status: SqlAgentStatus;
  retryCount: number;
  maxRetries: number;
}

export function createInitialSqlAgentState(input: {
  question: string;
  dbConfig: TenantDbConnectionConfig;
  businessId?: string | null;
  restaurantId?: string | null;
  salonId?: string | null;
  customerId?: string | null;
  industry?: SqlAgentIndustry | null;
  audience?: SqlAgentAudience | null;
  replyLanguage?: string | null;
  customerMessage?: string | null;
  maxRetries?: number;
}): SqlAgentState {
  const industry = input.industry ?? (input.salonId ? 'salon' : 'restaurant');
  const audience = input.audience ?? 'staff';
  const restaurantId = input.restaurantId ?? (industry === 'restaurant' ? input.businessId ?? null : null);
  const salonId = input.salonId ?? (industry === 'salon' ? input.businessId ?? null : null);

  return {
    question: input.question.trim(),
    businessId: input.businessId ?? restaurantId ?? salonId,
    restaurantId,
    salonId,
    customerId: input.customerId ?? null,
    industry,
    audience,
    replyLanguage: input.replyLanguage ?? null,
    customerMessage: input.customerMessage ?? null,
    allowedTables: allowedTablesForScope({
      audience,
      industry,
      restaurantId,
      salonId,
      customerId: input.customerId ?? null,
    }),
    dbConfig: input.dbConfig,
    dbType: input.dbConfig.dbType,
    schemaText: null,
    allTables: [],
    selectedTables: [],
    generatedSql: null,
    validatedSql: null,
    sqlValidationError: null,
    rows: null,
    rowCount: 0,
    executionError: null,
    answer: null,
    status: 'pending',
    retryCount: 0,
    maxRetries: input.maxRetries ?? 2,
  };
}

export type SqlAgentStateUpdate = Partial<SqlAgentState>;
