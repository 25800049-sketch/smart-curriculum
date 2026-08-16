import { z } from 'zod';
import { withAuth } from '@/server/auth/guard';
import { getAuditSummary, listAuditLog } from '@/server/audit/service';
import { parseQuery } from '@/server/http/request';
import { ok } from '@/server/http/response';

const ListQuerySchema = z.object({
  event: z.string().trim().max(60).optional(),
  limit: z.coerce.number().int().min(1).max(300).optional(),
});

export const GET = withAuth(
  async (req) => {
    const { event, limit } = parseQuery(req, ListQuerySchema);
    const [logs, summary] = await Promise.all([
      listAuditLog({ event, limit }),
      getAuditSummary(),
    ]);
    return ok({ logs, summary }, 'Activity log retrieved');
  },
  { permissions: ['audit.read'] },
);
