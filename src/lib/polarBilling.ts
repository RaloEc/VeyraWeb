import { supabase } from './supabase';

export type PolarPlanInterval = 'monthly' | 'yearly';

export interface PolarCheckoutResponse {
  checkout_url: string;
  checkout_id: string;
  environment: 'sandbox' | 'production';
}

export interface PolarPortalResponse {
  portal_url: string;
  environment: 'sandbox' | 'production';
}

async function extractFunctionErrorMessage(error: unknown, fallback: string): Promise<string> {
  if (error && typeof error === 'object') {
    const maybeCtx = (error as { context?: Response }).context;
    if (maybeCtx && typeof maybeCtx.json === 'function') {
      try {
        const body = await maybeCtx.clone().json();
        if (body?.error && typeof body.error === 'string') {
          return body.error;
        }
      } catch {
        // ignore JSON parse error
      }
    }
    const msg = (error as { message?: string }).message;
    if (msg) return msg;
  }
  return fallback;
}

export async function createPolarCheckoutSession(
  plan: PolarPlanInterval,
  successUrl?: string,
  returnUrl?: string
): Promise<PolarCheckoutResponse> {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://veyra-lake.vercel.app';
  const { data, error } = await supabase.functions.invoke<PolarCheckoutResponse>('polar-checkout', {
    body: {
      plan,
      success_url: successUrl ?? `${origin}/billing/return?checkout_id={CHECKOUT_ID}`,
      return_url: returnUrl ?? origin,
    },
  });

  if (error || !data?.checkout_url) {
    const msg = await extractFunctionErrorMessage(
      error,
      'No se pudo iniciar la sesión de pago. Intenta nuevamente.'
    );
    throw new Error(msg);
  }

  return data;
}

export async function createPolarPortalSession(returnUrl?: string): Promise<PolarPortalResponse> {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://veyra-lake.vercel.app';
  const { data, error } = await supabase.functions.invoke<PolarPortalResponse>('polar-portal', {
    body: {
      return_url: returnUrl ?? origin,
    },
  });

  if (error || !data?.portal_url) {
    const msg = await extractFunctionErrorMessage(
      error,
      'No se pudo abrir el portal de facturación.'
    );
    throw new Error(msg);
  }

  return data;
}
