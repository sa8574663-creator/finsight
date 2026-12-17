import { NextResponse } from 'next/server';
import { pingGateway } from '@/lib/ai';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const deep = searchParams.get('deep') === '1';
  try {
    const result = await pingGateway(deep);
    return NextResponse.json({
      ok: result.ok,
      gateway: 'z-ai-web-dev-sdk',
      model: deep ? 'chat' : 'sdk',
      message: result.message,
      latencyMs: result.latencyMs,
      checkedAt: new Date().toISOString(),
    });
  } catch (err) {
    return NextResponse.json({
      ok: false,
      gateway: 'z-ai-web-dev-sdk',
      message: 'Gateway AI tidak dapat dijangkau.',
      error: err instanceof Error ? err.message : 'kesalahan tak dikenal',
    }, { status: 502 });
  }
}
