import { HumanMessage, SystemMessage } from '@langchain/core/messages';
import { AiModelService } from '../../services/ai-model.service';
import {
  formatSqlAgentFailure,
  getErrorMessage,
} from '../../utils/format-failure';
import { normalizeModelContent } from '../../utils/model-content';
import { languageInstruction, resolveReplyLanguage } from '../../utils/reply-language';
import { SqlAgentState, SqlAgentStateUpdate } from '../sql-agent.state';

export function createGenerateAnswerNode(aiModelService: AiModelService) {
  return async (state: SqlAgentState): Promise<SqlAgentStateUpdate> => {
    try {
      const model = aiModelService.getAnswerModel();
      const rowsJson = JSON.stringify(state.rows ?? [], null, 2);

      const customer = state.audience === 'customer';
      const language = resolveReplyLanguage(
        state.customerMessage || state.question,
        null,
      );
      const forcedLanguage = state.replyLanguage === 'ur' || state.replyLanguage === 'en' || state.replyLanguage === 'roman_ur'
        ? state.replyLanguage
        : language;
      const response = await model.invoke([
        new SystemMessage(
          customer
            ? `You answer a WhatsApp customer.
${languageInstruction(forcedLanguage)}
Use only the query rows. If there is no data, say so. Do not invent numbers.
Money columns such as price, basePrice, amount, subtotal, total, deliveryFee, unitPrice, and lineTotal are minor units. Show PKR by dividing by 100.
Never mention SQL, table names, IDs, or other customers. Keep the reply short.`
            : `You are a business assistant. Answer clearly using the query results.
If there is no data, say so. Do not invent numbers not present in the rows.`,
        ),
        new HumanMessage(
          customer
            ? `Customer message: ${state.customerMessage || state.question}\nQuestion: ${state.question}\nRows: ${rowsJson}`
            : `Question: ${state.question}\nSQL: ${state.validatedSql}\nRows: ${rowsJson}`,
        ),
      ]);

      return {
        answer: normalizeModelContent(response.content),
        status: 'success',
      };
    } catch (error) {
      const message = getErrorMessage(error, 'Answer generation AI call failed');
      return {
        status: 'failed',
        answer: formatSqlAgentFailure(message, 'generate_answer'),
        executionError: message,
      };
    }
  };
}
