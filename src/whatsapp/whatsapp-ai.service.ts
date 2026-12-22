import { Injectable, Logger } from '@nestjs/common';
import { HumanMessage, SystemMessage } from '@langchain/core/messages';
import { AiModelService } from '../sql-agent/services/ai-model.service';
import { SqlAgentService } from '../sql-agent/sql-agent.service';
import { SqlAgentIndustry } from '../sql-agent/utils/customer-scope';
import { normalizeModelContent } from '../sql-agent/utils/model-content';
import {
    detectReplyLanguage,
    languageInstruction,
    replyMatchesLanguage,
    ReplyLanguage,
    resolveReplyLanguage,
} from '../sql-agent/utils/reply-language';

export type ReplyContext = {
    industry: SqlAgentIndustry;
    businessId: string;
    customerId: string;
    botPaused: boolean;
};

export type UnderstoodMessage = {
    intent: string;
    rewritten: string;
    needsLookup: boolean;
    lookupQuestion: string | null;
    language: ReplyLanguage;
};

const FLOW_TEXT: Record<string, string> = {
    menu: 'menu',
    checkout: 'done',
    pickup: 'pickup',
    delivery: 'delivery',
    cod: 'cod',
    online: 'online',
    confirm: 'confirm',
    cancel: 'cancel',
};

const LOOKUP_INTENTS = new Set(['status', 'question', 'greeting']);

@Injectable()
export class WhatsappAiService {
    private readonly logger = new Logger(WhatsappAiService.name);

    constructor(
        private readonly models: AiModelService,
        private readonly sqlAgent: SqlAgentService,
    ) {}

    isEnabled(): boolean {
        return this.models.isConfigured();
    }

    async understand(input: {
        industry: SqlAgentIndustry;
        text: string | null;
        type: string;
        previousText?: string | null;
    }): Promise<UnderstoodMessage> {
        const original = (input.text ?? '').trim();
        const language = resolveReplyLanguage(original, input.previousText);
        const fallback: UnderstoodMessage = {
            intent: 'other',
            rewritten: original,
            needsLookup: false,
            lookupQuestion: null,
            language,
        };
        if (!this.isEnabled() || !original || input.type === 'image' || input.type === 'location') {
            return fallback;
        }

        try {
            const model = this.models.getReplyModel();
            const response = await model.invoke([
                new SystemMessage(
                    `You understand messy WhatsApp messages for a ${input.industry} business.
Return ONLY JSON with keys: intent, rewritten, needsLookup, lookupQuestion, language.
language must be ur, roman_ur, or en, matching the language the customer expects.
intent must be one of: order, menu, checkout, pickup, delivery, cod, online, confirm, cancel, status, question, greeting, other.
rewritten is a short command the order system can match, e.g. "2 burger", "menu", "done", "pickup", "cod", "confirm".
needsLookup is true when the answer needs catalog, price, hours, order, appointment, or payment data.
lookupQuestion is a clear database question, or null.
Keep the customer's meaning. Do not invent items.`,
                ),
                new HumanMessage(original),
            ]);
            const parsed = this.parseJson(normalizeModelContent(response.content));
            if (!parsed) return fallback;
            const intent = typeof parsed.intent === 'string' ? parsed.intent : 'other';
            const rewritten =
                typeof parsed.rewritten === 'string' && parsed.rewritten.trim()
                    ? parsed.rewritten.trim()
                    : original;
            const needsLookup =
                parsed.needsLookup === true || LOOKUP_INTENTS.has(intent) || input.industry === 'salon';
            const lookupQuestion =
                typeof parsed.lookupQuestion === 'string' && parsed.lookupQuestion.trim()
                    ? parsed.lookupQuestion.trim()
                    : needsLookup
                      ? original
                      : null;
            const detected = detectReplyLanguage(original);
            const parsedLanguage =
                parsed.language === 'ur' || parsed.language === 'en' || parsed.language === 'roman_ur'
                    ? parsed.language
                    : null;
            return {
                intent,
                rewritten,
                needsLookup,
                lookupQuestion,
                language: detected ?? parsedLanguage ?? language,
            };
        } catch (error) {
            this.logger.warn(
                `WhatsApp understand failed: ${error instanceof Error ? error.message : String(error)}`,
            );
            return fallback;
        }
    }

    textForFlow(understood: UnderstoodMessage, original: string | null): string | null {
        if (!original) return original;
        if (FLOW_TEXT[understood.intent]) {
            return understood.rewritten || FLOW_TEXT[understood.intent];
        }
        if (understood.intent === 'order' && understood.rewritten) {
            return understood.rewritten;
        }
        return original;
    }

    async finishReply(input: {
        tenantId: string;
        context?: ReplyContext | null;
        originalText: string | null;
        previousText?: string | null;
        understood: UnderstoodMessage;
        operationalReply: string;
        imageCount: number;
    }): Promise<string> {
        if (!this.isEnabled() || input.context?.botPaused) {
            return input.operationalReply;
        }

        let lookupAnswer: string | null = null;
        const shouldLookup =
            Boolean(input.context) &&
            (input.understood.needsLookup || this.looksLikeFallback(input.operationalReply));
        if (shouldLookup && input.context) {
            lookupAnswer = await this.lookup({
                tenantId: input.tenantId,
                industry: input.context.industry,
                businessId: input.context.businessId,
                customerId: input.context.customerId,
                question: input.understood.lookupQuestion || input.originalText || input.operationalReply,
                customerMessage: input.originalText,
                language: input.understood.language,
            });
        }

        return this.composeReply({
            industry: input.context?.industry ?? 'restaurant',
            userMessage: input.originalText || '',
            previousText: input.previousText,
            language: input.understood.language,
            operationalReply: input.operationalReply,
            lookupAnswer,
            imageCount: input.imageCount,
        });
    }

    async composeReply(input: {
        industry: SqlAgentIndustry;
        userMessage: string;
        previousText?: string | null;
        language?: ReplyLanguage | null;
        operationalReply: string;
        lookupAnswer?: string | null;
        imageCount?: number;
    }): Promise<string> {
        if (!this.isEnabled()) {
            return input.operationalReply;
        }

        const language = input.language ?? resolveReplyLanguage(input.userMessage, input.previousText);

        try {
            const reply = await this.writeReply(input, language);
            if (reply && this.keepsRequiredFacts(input.operationalReply, reply) && replyMatchesLanguage(reply, language)) {
                return reply;
            }
            const retry = await this.writeReply(input, language);
            if (retry && this.keepsRequiredFacts(input.operationalReply, retry)) {
                return retry;
            }
            return reply && this.keepsRequiredFacts(input.operationalReply, reply)
                ? reply
                : input.operationalReply;
        } catch (error) {
            this.logger.warn(
                `WhatsApp reply compose failed: ${error instanceof Error ? error.message : String(error)}`,
            );
            return input.operationalReply;
        }
    }

    private async writeReply(
        input: {
            industry: SqlAgentIndustry;
            userMessage: string;
            operationalReply: string;
            lookupAnswer?: string | null;
            imageCount?: number;
        },
        language: ReplyLanguage,
    ): Promise<string> {
        const model = this.models.getReplyModel();
        const response = await model.invoke([
            new SystemMessage(
                `You write short WhatsApp replies for a ${input.industry} business.
${languageInstruction(language)}
The operational reply and database facts may be in English. Translate the meaning into the customer's expected language.
Use only the facts given. Do not invent prices, order numbers, bank details, or availability.
Keep required next steps from the operational reply, such as pickup/delivery, COD/online, confirm, location, or payment screenshot.
If bank details or an order/appointment number are in the operational reply, keep them exactly.
If menu images are being sent, keep the caption short.
No markdown tables. No SQL. No internal IDs.`,
            ),
            new HumanMessage(
                [
                    `Customer: ${input.userMessage || '(no text)'}`,
                    `Expected language: ${language}`,
                    `Operational reply:\n${input.operationalReply}`,
                    input.lookupAnswer ? `Database facts:\n${input.lookupAnswer}` : '',
                    `Menu images: ${input.imageCount ?? 0}`,
                ]
                    .filter(Boolean)
                    .join('\n\n'),
            ),
        ]);
        return normalizeModelContent(response.content);
    }

    private async lookup(input: {
        tenantId: string;
        industry: SqlAgentIndustry;
        businessId: string;
        customerId: string;
        question: string;
        customerMessage?: string | null;
        language: ReplyLanguage;
    }): Promise<string | null> {
        try {
            const result = await this.sqlAgent.chat({
                tenantId: input.tenantId,
                message: input.question,
                industry: input.industry,
                audience: 'customer',
                customerId: input.customerId,
                restaurantId: input.industry === 'restaurant' ? input.businessId : null,
                salonId: input.industry === 'salon' ? input.businessId : null,
                businessId: input.businessId,
                replyLanguage: input.language,
                customerMessage: input.customerMessage,
            });
            if (result.status !== 'success' || !result.answer?.trim()) {
                return null;
            }
            return result.answer.trim();
        } catch (error) {
            this.logger.warn(
                `SQL agent lookup failed: ${error instanceof Error ? error.message : String(error)}`,
            );
            return null;
        }
    }

    private looksLikeFallback(reply: string): boolean {
        return /please reply with an item|could not match|here are our services|did not match the menu|menu is not available/i.test(
            reply,
        );
    }

    private keepsRequiredFacts(original: string, reply: string): boolean {
        const tokens = [
            ...original.matchAll(/#([A-Za-z0-9-]+)/g),
            ...original.matchAll(/PKR\s+[0-9,]+\.\d{2}/g),
            ...original.matchAll(/Account #:\s*(\S+)/g),
            ...original.matchAll(/IBAN:\s*(\S+)/g),
        ]
            .map((match) => match[1] || match[0])
            .filter(Boolean);
        return tokens.every((token) => reply.includes(token));
    }

    private parseJson(raw: string): Record<string, unknown> | null {
        const trimmed = raw.trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
        try {
            const parsed = JSON.parse(trimmed) as unknown;
            return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
                ? (parsed as Record<string, unknown>)
                : null;
        } catch {
            const match = trimmed.match(/\{[\s\S]*\}/);
            if (!match) return null;
            try {
                const parsed = JSON.parse(match[0]) as unknown;
                return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
                    ? (parsed as Record<string, unknown>)
                    : null;
            } catch {
                return null;
            }
        }
    }
}
