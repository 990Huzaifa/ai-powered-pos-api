import { Injectable, Logger } from '@nestjs/common';
import axios, { AxiosError } from 'axios';
import { FBR_DI_BASE } from './fbr.constants';
import type { FbrInvoicePayload } from './fbr-payload';

export type FbrDiResponse = {
    invoiceNumber?: string;
    dated?: string;
    validationResponse?: {
        statusCode?: string;
        status?: string;
        error?: string;
        errorCode?: string | null;
        invoiceStatuses?: Array<{
            itemSNo?: string;
            statusCode?: string;
            status?: string;
            invoiceNo?: string | null;
            errorCode?: string | null;
            error?: string;
        }> | null;
    };
};

@Injectable()
export class FbrClient {
    private readonly logger = new Logger(FbrClient.name);

    private headers(token: string) {
        return {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
        };
    }

    private path(sandbox: boolean, kind: 'post' | 'validate') {
        const suffix = sandbox ? '_sb' : '';
        return kind === 'post'
            ? `${FBR_DI_BASE}/di_data/v1/di/postinvoicedata${suffix}`
            : `${FBR_DI_BASE}/di_data/v1/di/validateinvoicedata${suffix}`;
    }

    async validate(token: string, sandbox: boolean, payload: FbrInvoicePayload) {
        return this.send(this.path(sandbox, 'validate'), token, payload);
    }

    async post(token: string, sandbox: boolean, payload: FbrInvoicePayload) {
        return this.send(this.path(sandbox, 'post'), token, payload);
    }

    async getProvinces(token: string) {
        return this.get(`${FBR_DI_BASE}/pdi/v1/provinces`, token);
    }

    async getUom(token: string) {
        return this.get(`${FBR_DI_BASE}/pdi/v1/uom`, token);
    }

    async getItemCodes(token: string) {
        return this.get(`${FBR_DI_BASE}/pdi/v1/itemdesccode`, token);
    }

    async getDocTypes(token: string) {
        return this.get(`${FBR_DI_BASE}/pdi/v1/doctypecode`, token);
    }

    async getTransTypes(token: string) {
        return this.get(`${FBR_DI_BASE}/pdi/v1/transtypecode`, token);
    }

    async getSroItems(token: string) {
        return this.get(`${FBR_DI_BASE}/pdi/v1/sroitemcode`, token);
    }

    async getHsUom(token: string, hsCode: string) {
        return this.get(
            `${FBR_DI_BASE}/pdi/v2/HS_UOM?hs_code=${encodeURIComponent(hsCode)}&annexure_id=3`,
            token,
        );
    }

    async lookupRegistration(token: string, registrationNo: string) {
        try {
            const { data } = await axios.get(`${FBR_DI_BASE}/dist/v1/Get_Reg_Type`, {
                headers: this.headers(token),
                params: { Registration_No: registrationNo },
                timeout: 15000,
            });
            return data;
        } catch (error) {
            throw this.wrap(error);
        }
    }

    async lookupStatl(token: string, registrationNo: string, date: string) {
        try {
            const { data } = await axios.get(`${FBR_DI_BASE}/dist/v1/statl`, {
                headers: this.headers(token),
                params: { regno: registrationNo, date },
                timeout: 15000,
            });
            return data;
        } catch (error) {
            throw this.wrap(error);
        }
    }

    private async send(url: string, token: string, payload: FbrInvoicePayload) {
        try {
            const { data } = await axios.post<FbrDiResponse>(url, payload, {
                headers: this.headers(token),
                timeout: 20000,
            });
            return data;
        } catch (error) {
            throw this.wrap(error);
        }
    }

    private async get(url: string, token: string) {
        try {
            const { data } = await axios.get(url, {
                headers: this.headers(token),
                timeout: 20000,
            });
            return data;
        } catch (error) {
            throw this.wrap(error);
        }
    }

    private wrap(error: unknown) {
        if (error instanceof AxiosError) {
            const status = error.response?.status;
            const body = error.response?.data;
            this.logger.warn(`FBR request failed (${status ?? 'network'}): ${error.message}`);
            const wrapped = new Error(
                status === 401
                    ? 'FBR token is invalid or not authorized'
                    : typeof body === 'string'
                      ? body
                      : error.message,
            );
            (wrapped as Error & { status?: number; body?: unknown }).status = status;
            (wrapped as Error & { body?: unknown }).body = body;
            return wrapped;
        }
        return error instanceof Error ? error : new Error('FBR request failed');
    }
}
