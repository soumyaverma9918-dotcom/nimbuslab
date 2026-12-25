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
          <h2 className="text-lg font-semibold tracking-tight text-ink">
            Activity Logs
          </h2>
          <p className="text-xs text-muted mt-0.5">
            Immutable PostgreSQL audit stream powering metering, billing, and migration tracking.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-md border border-line bg-card p-0.5 text-xs">
            <button
              onClick={() => setTab('lifecycle')}
              className={`rounded px-3 py-1 font-medium transition-colors ${
                tab === 'lifecycle' ? 'bg-elevated text-ink' : 'text-muted hover:text-ink'
              }`}
            >
              Lifecycle ({events.length})
            </button>
            <button
              onClick={() => setTab('migrations')}
              className={`rounded px-3 py-1 font-medium transition-colors ${
                tab === 'migrations' ? 'bg-elevated text-ink' : 'text-muted hover:text-ink'
              }`}
            >
              Migrations ({migrations.length})
            </button>
          </div>
          {tab === 'lifecycle' && (
            <select
              value={eventFilter}
              onChange={(e) => setEventFilter(e.target.value)}
              className="infra-select py-1.5 text-xs font-mono"
            >
              <option value="all">event:all</option>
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
              title="No activity logs recorded"
              description="Instance lifecycle events (create, start, stop, terminate, migrate) stream here in real time."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-line bg-elevated/50 text-[10px] font-semibold uppercase tracking-wider text-muted">
                    <th className="px-4 py-2.5">Timestamp</th>
                    <th className="px-4 py-2.5">Event</th>
                    <th className="px-4 py-2.5">Instance</th>
                    <th className="px-4 py-2.5">Tenant</th>
                    <th className="px-4 py-2.5">Node</th>
                    <th className="px-4 py-2.5">Spec</th>
                    <th className="px-4 py-2.5">Detail</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line font-mono text-[11px]">
                  {filteredEvents.map((e) => (
                    <tr
                      key={e.id}
                      className="hover:bg-elevated/35 transition-colors"
                    >
                      <td className="px-4 py-2.5 text-muted whitespace-nowrap tabular-nums">
                        {formatDateTime(e.occurredAt)}
                      </td>
                      <td className="px-4 py-2.5 font-sans">
                        <StatusBadge status={e.eventType} />
                      </td>
                      <td className="px-4 py-2.5 font-semibold text-ink">
                        {e.vmName}
                      </td>
                      <td className="px-4 py-2.5 font-sans text-muted">
                        {e.tenantName}
                      </td>
                      <td className="px-4 py-2.5 text-ink/85 whitespace-nowrap">
                        {e.fromHostId && e.toHostId && e.fromHostId !== e.toHostId ? (
                          <span>
                            {e.fromHostId}{' '}
                            <span className="text-accent-soft">→ {e.toHostId}</span>
                          </span>
                        ) : (
                          e.hostId || '-'
                        )}
                      </td>
                      <td className="px-4 py-2.5 tabular-nums text-muted whitespace-nowrap">
                        {e.vcpuSnapshot}v/{e.ramGbSnapshot}G
                      </td>
                      <td className="px-4 py-2.5 font-sans text-muted max-w-xs truncate">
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
            title="No migrations recorded"
            description="Live migrations performed by admins or host consolidation appear here."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-line bg-elevated/50 text-[10px] font-semibold uppercase tracking-wider text-muted">
                  <th className="px-4 py-2.5">Timestamp</th>
                  <th className="px-4 py-2.5">Instance</th>
                  <th className="px-4 py-2.5">Tenant</th>
                  <th className="px-4 py-2.5">Route</th>
                  <th className="px-4 py-2.5">Operator</th>
                  <th className="px-4 py-2.5">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line font-mono text-[11px]">
                {migrations.map((m) => (
                  <tr
                    key={m.id}
                    className="hover:bg-elevated/35 transition-colors"
                  >
                    <td className="px-4 py-2.5 text-muted whitespace-nowrap tabular-nums">
                      {formatDateTime(m.migratedAt)}
                    </td>
                    <td className="px-4 py-2.5 font-semibold text-ink">{m.vmName}</td>
                    <td className="px-4 py-2.5 font-sans text-muted">{m.tenantName}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <span className="text-muted">{m.fromHostId}</span>
                      <span className="mx-1.5 text-accent-soft">→</span>
                      <span className="text-accent-soft font-semibold">{m.toHostId}</span>
                    </td>
                    <td className="px-4 py-2.5 font-sans text-muted">
                      {m.initiatedByName || 'System'}
                    </td>
                    <td className="px-4 py-2.5 font-sans text-muted">{m.reason || '-'}</td>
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
