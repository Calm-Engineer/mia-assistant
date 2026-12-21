import MiaChat from '@/components/MiaChat';

export default async function ChatPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  // Next.js 15+: searchParams is a Promise.
  const { q } = await searchParams;
  const initialMessage = typeof q === 'string' ? decodeURIComponent(q) : '';
  return (
    <main className="h-screen">
      <MiaChat
        sidebarStats={{
          emailCount: undefined,
          todaysTasks: undefined,
          nextMeeting: undefined,
        }}
        initialMessage={initialMessage}
      />
    </main>
  );
}
