import { useState } from 'react';
import { ArrowRightLeft, ScrollText } from 'lucide-react';
import { MigrationEvent, VmEvent } from '../types';
import { Card, EmptyState, formatDateTime, StatusBadge } from '../components/ui';

export function EventsPage({
  events,
  migrations,
}: {
  events: VmEvent[];
  migrations: MigrationEvent[];
}) {
  const [tab, setTab] = useState<'lifecycle' | 'migrations'>('lifecycle');
  const [eventFilter, setEventFilter] = useState('all');

  const filteredEvents =
    eventFilter === 'all'
      ? events
      : events.filter((e) => e.eventType === eventFilter);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Events & Audit Log
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Immutable PostgreSQL event log powering metering, billing, and migration audits.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-md border border-slate-200 bg-slate-100 p-0.5 text-xs">
            <button
              onClick={() => setTab('lifecycle')}
              className={`rounded px-3 py-1 font-medium transition-colors ${
                tab === 'lifecycle' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Lifecycle ({events.length})
            </button>
            <button
              onClick={() => setTab('migrations')}
              className={`rounded px-3 py-1 font-medium transition-colors ${
                tab === 'migrations' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Migrations ({migrations.length})
            </button>
          </div>
          {tab === 'lifecycle' && (
            <select
              value={eventFilter}
              onChange={(e) => setEventFilter(e.target.value)}
              className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
            >
              <option value="all">All types</option>
              <option value="created">created</option>
              <option value="started">started</option>
              <option value="stopped">stopped</option>
              <option value="terminated">terminated</option>
              <option value="migrated">migrated</option>
              <option value="autoscaled">autoscaled</option>
            </select>
          )}
        </div>
      </div>

      <Card className="overflow-hidden">
        {tab === 'lifecycle' ? (
          filteredEvents.length === 0 ? (
            <EmptyState
              icon={<ScrollText className="h-5 w-5" />}
              title="No events recorded"
              description="VM creation, start, stop, termination, and migration events will appear here."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    <th className="px-4 py-2.5">Timestamp</th>
                    <th className="px-4 py-2.5">Event</th>
                    <th className="px-4 py-2.5">VM</th>
                    <th className="px-4 py-2.5">Tenant</th>
                    <th className="px-4 py-2.5">Host</th>
                    <th className="px-4 py-2.5">Spec</th>
                    <th className="px-4 py-2.5">Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredEvents.map((e) => (
                    <tr key={e.id} className="hover:bg-slate-50/60">
                      <td className="px-4 py-2.5 text-slate-500 whitespace-nowrap tabular-nums">
                        {formatDateTime(e.occurredAt)}
                      </td>
                      <td className="px-4 py-2.5">
                        <StatusBadge status={e.eventType} />
                      </td>
                      <td className="px-4 py-2.5 font-medium text-slate-900">{e.vmName}</td>
                      <td className="px-4 py-2.5 text-slate-600">{e.tenantName}</td>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-slate-700">
                        {e.fromHostId && e.toHostId && e.fromHostId !== e.toHostId
                          ? `${e.fromHostId} → ${e.toHostId}`
                          : e.hostId || '-'}
                      </td>
                      <td className="px-4 py-2.5 tabular-nums text-slate-600 whitespace-nowrap">
                        {e.vcpuSnapshot}v / {e.ramGbSnapshot}G
                      </td>
                      <td className="px-4 py-2.5 text-slate-600 max-w-xs truncate">
                        {e.reason || '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : migrations.length === 0 ? (
          <EmptyState
            icon={<ArrowRightLeft className="h-5 w-5" />}
            title="No migrations yet"
            description="Live migrations initiated by an admin or host consolidation will be logged here."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-4 py-2.5">Timestamp</th>
                  <th className="px-4 py-2.5">VM</th>
                  <th className="px-4 py-2.5">Tenant</th>
                  <th className="px-4 py-2.5">Route</th>
                  <th className="px-4 py-2.5">Initiated By</th>
                  <th className="px-4 py-2.5">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {migrations.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-2.5 text-slate-500 whitespace-nowrap tabular-nums">
                      {formatDateTime(m.migratedAt)}
                    </td>
                    <td className="px-4 py-2.5 font-medium text-slate-900">{m.vmName}</td>
                    <td className="px-4 py-2.5 text-slate-600">{m.tenantName}</td>
                    <td className="px-4 py-2.5 font-mono text-[11px] text-blue-700 font-medium">
                      {m.fromHostId} → {m.toHostId}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">
                      {m.initiatedByName || 'System'}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">{m.reason || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
