import { prisma } from '@/lib/prisma';
import { startOfDay, endOfDay, addDays, parseISO, format, isValid } from 'date-fns';

export type TaskPriority = 'high' | 'medium' | 'low';
export type TaskFilter = 'all' | 'today' | 'overdue' | 'completed' | 'pending';

export interface TaskRecord {
  id: string;
  title: string;
  description: string | null;
  dueDate: Date | null;
  priority: string;
  status: string;
  createdAt: Date;
  completedAt: Date | null;
}

function toPlainTask(t: TaskRecord): Record<string, unknown> {
  return {
    id: t.id,
    title: t.title,
    description: t.description,
    dueDate: t.dueDate?.toISOString() ?? null,
    priority: t.priority,
    status: t.status,
    createdAt: t.createdAt.toISOString(),
    completedAt: t.completedAt?.toISOString() ?? null,
  };
}

function toReadableTask(t: TaskRecord): string {
  const due = t.dueDate ? format(t.dueDate, 'MMM d, yyyy') : 'no due date';
  return `• [${t.priority}] ${t.title} (due ${due})${t.status === 'completed' ? ' ✓' : ''}`;
}

/** 1. Create a task */
export async function createTask(
  title: string,
  description?: string,
  dueDate?: string,
  priority: TaskPriority = 'medium'
): Promise<{ success: boolean; task?: Record<string, unknown>; readable?: string; error?: string }> {
  try {
    const due =
      dueDate && typeof dueDate === 'string' && dueDate.trim().length >= 10
        ? (() => {
            const d = parseISO(dueDate.trim());
            return isValid(d) ? d : undefined;
          })()
        : undefined;
    const validPriority = ['high', 'medium', 'low'].includes(priority) ? priority : 'medium';
    const task = await prisma.task.create({
      data: {
        title,
        description: description ?? undefined,
        dueDate: due ?? undefined,
        priority: validPriority,
        status: 'pending',
      },
    });
    const readable = `Created task "${title}" (${validPriority} priority${due ? `, due ${format(due, 'MMM d')}` : ''}).`;
    return { success: true, task: toPlainTask(task as TaskRecord), readable };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { success: false, error: message };
  }
}

/** 2. Fetch tasks by filter */
export async function getTasks(
  filter: TaskFilter
): Promise<{ success: boolean; tasks?: Record<string, unknown>[]; readable?: string; error?: string }> {
  try {
    const now = new Date();
    const todayStart = startOfDay(now);
    const todayEnd = endOfDay(now);

    const where: { status?: string; dueDate?: { gte?: Date; lte?: Date; lt?: Date } } = {};

    switch (filter) {
      case 'pending':
        where.status = 'pending';
        break;
      case 'today':
        where.dueDate = { gte: todayStart, lte: todayEnd };
        where.status = 'pending';
        break;
      case 'overdue':
        where.dueDate = { lt: todayStart };
        where.status = 'pending';
        break;
      case 'completed':
        where.status = 'completed';
        break;
      case 'all':
      default:
        break;
    }

    const list = await prisma.task.findMany({
      where,
      orderBy: [{ dueDate: 'asc' }, { createdAt: 'asc' }],
    });

    const tasks = list.map((t) => toPlainTask(t as TaskRecord));
    const lines = list.map((t) => toReadableTask(t as TaskRecord));
    const readable = lines.length ? lines.join('\n') : `No ${filter} tasks found.`;
    return { success: true, tasks, readable };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { success: false, error: message };
  }
}

/** 3. Update task details */
export async function updateTask(
  taskId: string,
  updates: { title?: string; description?: string; dueDate?: string }
): Promise<{ success: boolean; task?: Record<string, unknown>; readable?: string; error?: string }> {
  try {
    const data: { title?: string; description?: string; dueDate?: Date } = {};
    if (updates.title !== undefined) data.title = updates.title;
    if (updates.description !== undefined) data.description = updates.description;
    if (updates.dueDate !== undefined) data.dueDate = updates.dueDate ? parseISO(updates.dueDate) : undefined;
    const task = await prisma.task.update({
      where: { id: taskId },
      data,
    });
    return { success: true, task: toPlainTask(task as TaskRecord), readable: `Updated task "${task.title}".` };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { success: false, error: message };
  }
}

/** 4. Mark task as done */
export async function completeTask(taskId: string): Promise<{ success: boolean; readable?: string; error?: string }> {
  try {
    const task = await prisma.task.update({
      where: { id: taskId },
      data: { status: 'completed', completedAt: new Date() },
    });
    return { success: true, readable: `Marked "${task.title}" as completed.` };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { success: false, error: message };
  }
}

/** 5. Remove task */
export async function deleteTask(taskId: string): Promise<{ success: boolean; readable?: string; error?: string }> {
  try {
    await prisma.task.delete({ where: { id: taskId } });
    return { success: true, readable: 'Task deleted.' };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { success: false, error: message };
  }
}

/** 6. List all overdue tasks */
export async function getOverdueTasks(): Promise<{
  success: boolean;
  tasks?: Record<string, unknown>[];
  readable?: string;
  error?: string;
}> {
  return getTasks('overdue');
}

/** 7. Change task priority */
export async function setPriority(
  taskId: string,
  priority: string
): Promise<{ success: boolean; readable?: string; error?: string }> {
  try {
    const valid = ['high', 'medium', 'low'].includes(priority.toLowerCase()) ? priority.toLowerCase() : 'medium';
    const task = await prisma.task.update({
      where: { id: taskId },
      data: { priority: valid },
    });
    return { success: true, readable: `Set "${task.title}" to ${valid} priority.` };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { success: false, error: message };
  }
}

/** 8. Pending tasks due in the next N days (excluding today). */
export async function getUpcomingTasks(
  days: number = 7
): Promise<{ success: boolean; tasks?: Record<string, unknown>[]; readable?: string; error?: string }> {
  try {
    const now = new Date();
    const todayEnd = endOfDay(now);
    const windowEnd = endOfDay(addDays(now, days));
    const list = await prisma.task.findMany({
      where: {
        status: 'pending',
        dueDate: { gt: todayEnd, lte: windowEnd },
      },
      orderBy: [{ dueDate: 'asc' }, { priority: 'asc' }, { createdAt: 'asc' }],
    });
    const tasks = list.map((t) => toPlainTask(t as TaskRecord));
    const lines = list.map((t) => toReadableTask(t as TaskRecord));
    const readable = lines.length ? lines.join('\n') : `No upcoming tasks in the next ${days} days.`;
    return { success: true, tasks, readable };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { success: false, error: message };
  }
}

/** 9. Today's task overview with completion % */
export async function getDailySummary(): Promise<{
  success: boolean;
  summary?: string;
  total?: number;
  completed?: number;
  pending?: number;
  completionPercent?: number;
  readable?: string;
  error?: string;
}> {
  try {
    const now = new Date();
    const todayStart = startOfDay(now);
    const todayEnd = endOfDay(now);
    const [allToday, completedToday] = await Promise.all([
      prisma.task.findMany({
        where: { dueDate: { gte: todayStart, lte: todayEnd } },
        orderBy: [{ priority: 'asc' }, { dueDate: 'asc' }],
      }),
      prisma.task.count({
        where: {
          dueDate: { gte: todayStart, lte: todayEnd },
          status: 'completed',
        },
      }),
    ]);
    const total = allToday.length;
    const completed = completedToday;
    const pending = total - completed;
    const completionPercent = total > 0 ? Math.round((completed / total) * 100) : 100;
    const lines = allToday.map((t) => toReadableTask(t as TaskRecord));
    const summary = lines.length ? lines.join('\n') : 'No tasks due today.';
    const readable = `Today's summary: ${completed}/${total} tasks done (${completionPercent}%).\n${summary}`;
    return {
      success: true,
      summary,
      total,
      completed,
      pending,
      completionPercent,
      readable,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { success: false, error: message };
  }
}
