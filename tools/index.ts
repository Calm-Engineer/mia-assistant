export {
  readEmails,
  summarizeEmails,
  draftReply,
  sendEmail,
  searchEmails,
  markAsRead,
  getUnreadCount,
} from './email-tools';
export type { Email } from './email-tools';

export {
  getEvents,
  createEvent,
  deleteEvent,
  updateEvent,
  checkAvailability,
  setReminder,
  getTodaySchedule,
  findNextFreeSlot,
} from './calendar-tools';
export type { CalendarEvent } from './calendar-tools';

export {
  createTask,
  getTasks,
  updateTask,
  completeTask,
  deleteTask,
  getOverdueTasks,
  setPriority,
  getDailySummary,
} from './task-tools';
export type { TaskRecord, TaskPriority, TaskFilter } from './task-tools';

export {
  webSearch,
  fetchPageContent,
  getNewsHeadlines,
  researchTopic,
} from './research-tools';
export type { SearchResult } from './research-tools';

export {
  storeNote,
  retrieveNote,
  saveContact,
  getContact,
  rememberPreference,
  storePreference,
  getPreference,
  storeConversationContext,
  getRecentContext,
  getRecentContextForSession,
  searchMemory,
  summarizeAndStoreConversation,
} from './memory-tools';

export {
  uploadDocument,
  extractText,
  summarizeDocument,
  extractKeyInfo,
  organizeDocument,
  searchDocuments,
  compareDocuments,
  exportSummary,
} from './document-tools';
export type { DocumentCategory } from './document-tools';
