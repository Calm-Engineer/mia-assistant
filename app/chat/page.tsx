import MiaChat from '@/components/MiaChat';

export default function ChatPage({
  searchParams,
}: {
  searchParams: { q?: string };
}) {
  const initialMessage = typeof searchParams?.q === 'string' ? decodeURIComponent(searchParams.q) : '';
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
