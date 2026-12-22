import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ChatOpenAI } from '@langchain/openai';

const GPT_6_LUNA = 'gpt-6-luna';

type Gpt6ReasoningEffort = 'none' | 'low' | 'medium' | 'high' | 'xhigh' | 'max';

interface BuildModelOptions {
  maxTokens: number;
  reasoningEffort?: Gpt6ReasoningEffort;
  streaming?: boolean;
  cacheKey: string;
}

@Injectable()
export class AiModelService {
  constructor(private readonly configService: ConfigService) {}

  private getApiKey(): string {
    const key = this.configService
      .get<string>('OPENAI_API_KEY')
      ?.trim();

    if (!key) {
      throw new Error('OPENAI_API_KEY is missing in .env');
    }

    return key;
  }

  private getSqlReasoningEffort(): Gpt6ReasoningEffort {
    const effort =
      this.configService
        .get<string>('SQL_REASONING_EFFORT')
        ?.trim()
        .toLowerCase() || 'low';

    const allowed: Gpt6ReasoningEffort[] = [
      'none',
      'low',
      'medium',
      'high',
      'xhigh',
      'max',
    ];

    if (effort === 'minimal') {
      return 'none';
    }

    return allowed.includes(effort as Gpt6ReasoningEffort)
      ? (effort as Gpt6ReasoningEffort)
      : 'low';
  }

  private buildModel(options: BuildModelOptions): ChatOpenAI {
    return new ChatOpenAI({
      apiKey: this.getApiKey(),
      model: GPT_6_LUNA,
      maxTokens: options.maxTokens,
      timeout: 30_000,
      maxRetries: 1,
      streaming: options.streaming ?? false,
      useResponsesApi: true,
      reasoning: {
        effort: options.reasoningEffort ?? 'low',
      },
      verbosity: 'low',
      promptCacheKey: options.cacheKey,
    });
  }

  private getSqlMaxTokens(): number {
    const raw = this.configService.get<string>('SQL_AGENT_MAX_TOKENS')?.trim();
    const parsed = raw ? Number.parseInt(raw, 10) : NaN;
    if (Number.isFinite(parsed) && parsed >= 400) {
      return parsed;
    }
    return 2000;
  }

  getSqlModel(): ChatOpenAI {
    return this.buildModel({
      reasoningEffort: this.getSqlReasoningEffort(),
      maxTokens: this.getSqlMaxTokens(),
      streaming: false,
      cacheKey: 'sql-agent-schema-v1',
    });
  }

  getAnswerModel(): ChatOpenAI {
    return this.buildModel({
      reasoningEffort: 'low',
      maxTokens: 800,
      streaming: true,
      cacheKey: 'sql-agent-answer-v1',
    });
  }

  getReplyModel(): ChatOpenAI {
    return this.buildModel({
      reasoningEffort: 'low',
      maxTokens: 700,
      streaming: false,
      cacheKey: 'whatsapp-reply-v1',
    });
  }

  isConfigured(): boolean {
    const key = this.configService.get<string>('OPENAI_API_KEY')?.trim();
    return Boolean(key && key !== 'your_openai_api_key');
  }
}
