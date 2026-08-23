import { NextRequest, NextResponse } from 'next/server';
import { getPreference } from '@/tools/memory-tools';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const key = request.nextUrl.searchParams.get('key');
  if (!key?.trim()) {
    return NextResponse.json({ error: 'Query param "key" is required' }, { status: 400 });
  }
  try {
    const result = await getPreference(key.trim());
    if (!result.success) {
      return NextResponse.json({ value: null, error: result.error }, { status: 500 });
    }
    return NextResponse.json({ value: result.value ?? null });
  } catch (err) {
    console.error('[GET /api/preference]', err);
    return NextResponse.json({ value: null, error: 'Failed to get preference' }, { status: 500 });
  }
}
