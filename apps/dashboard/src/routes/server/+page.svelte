<script lang="ts">
  import LogLines from '#/lib/components/LogLines';
  import NoData from '#/lib/components/NoData';
  import Pager from '#/lib/components/Pager';
  import Pill from '#/lib/components/Pill';
  import Admins from '#/lib/components/status/Admins';
  import WorldSettings from '#/lib/components/status/WorldSettings';
  import BossProgress from '#/lib/components/status/BossProgress';
  import SaveHistory from '#/lib/components/status/SaveHistory';
  import StatGrid from '#/lib/components/StatGrid';
  import { live, useSnapshot } from '#/lib/live.svelte';
  import { PANEL_PAGE_SIZE } from '#/lib/models/pages';
  import { DAY_MS } from '#/lib/models/time';
  import { serverPill, steamPill, warningPill } from '#/lib/pills';
  import { playersOf } from '#/lib/players';
  import { linesAt, mergedSource, playerSource, serverSource } from '#/lib/sources';
  import { gigabytesLabel, isServerOnline, onlinePlayers, serverWarnings, upStretches } from '#/lib/status';
  import { clockTime, dayPercent, durationLabel, viewerTimeZone, whenLabel } from '#/lib/time';

  /** Getter for the snapshot the layout shares. */
  const getSnapshot = useSnapshot();

  /** Current snapshot. */
  const snapshot = $derived(getSnapshot());

  /** Problems worth a look, newest first. */
  const warnings = $derived(serverWarnings(snapshot));
</script>

{#if snapshot.lastLineUtc === null}
  <NoData />
{:else if live.nowMs !== null}
  {@const nowMs = live.nowMs}
  {@const timeZone = viewerTimeZone()}
  {@const isUp = isServerOnline(snapshot, nowMs)}
  {@const lastSave = snapshot.saves.at(-1)}
  {@const startMs = nowMs - DAY_MS}
  {@const upParts = upStretches(snapshot, nowMs)}
  <div class="server">
    <StatGrid
      stats={[
        { label: 'Status', value: serverPill(isUp), source: mergedSource([serverSource(snapshot, 'runs'), serverSource(snapshot, 'latest')]) },
        {
          label: 'Up for',
          value: isUp && snapshot.startedUtc ? durationLabel(nowMs - Date.parse(snapshot.startedUtc)) : '–',
          source: serverSource(snapshot, 'runs'),
        },
        {
          label: 'Players online',
          value: String(onlinePlayers(snapshot, nowMs).length),
          source: mergedSource(
            playersOf(snapshot, nowMs)
              .filter((player) => player.isOnline)
              .map((player) => playerSource(snapshot, player, 'visits')),
          ),
        },
        { label: 'World', value: snapshot.world ?? 'Not in this log', source: serverSource(snapshot, 'runs') },
        { label: 'In-game day', value: snapshot.day === null ? '–' : String(snapshot.day), source: serverSource(snapshot, 'day') },
        { label: 'Last log line', value: whenLabel(snapshot.lastLineUtc, timeZone, nowMs), source: serverSource(snapshot, 'latest') },
        {
          label: 'Last save',
          value: lastSave ? `${whenLabel(lastSave.timeUtc, timeZone, nowMs)} · ${lastSave.durationMs} ms` : '–',
          source: lastSave ? linesAt(serverSource(snapshot, 'saves').lines, lastSave.timeUtc) : undefined,
        },
        { label: 'Disk free', value: snapshot.diskSpace ? gigabytesLabel(snapshot.diskSpace.availableBytes) : '–', source: serverSource(snapshot, 'disk') },
        { label: 'Game version', value: snapshot.version ?? '–', source: serverSource(snapshot, 'version') },
        { label: 'Steam', value: steamPill(snapshot.isGameServerConnected), source: serverSource(snapshot, 'steam') },
      ]}
    />

    <BossProgress {snapshot} />

    <section class="panel" aria-labelledby="uptime-title">
      <h2 id="uptime-title" class="panel-title">UPTIME, LAST 24 HOURS</h2>
      <div class="bar" role="img" aria-label="Server up {upParts.map((part) => `${clockTime(new Date(part.startMs).toISOString(), timeZone)} to ${clockTime(new Date(part.endMs).toISOString(), timeZone)}`).join(', ') || 'never in the last 24 hours'}">
        {#each upParts as part (part.startMs)}
          <div class="up" style:left={dayPercent(part.startMs, startMs)} style:width="max(2px, {dayPercent(part.endMs, part.startMs)})"></div>
        {/each}
      </div>
      <div class="axis mono muted">
        <span>{clockTime(new Date(startMs).toISOString(), timeZone)} yesterday</span>
        <span>now</span>
      </div>
      <p class="muted"><span class="swatch" aria-hidden="true"></span>Up. Gaps mean no log lines, or before the dashboard started.</p>
    </section>

    <SaveHistory {snapshot} {timeZone} {nowMs} />

    <WorldSettings />

    <Admins {snapshot} {nowMs} />

    <section class="panel" aria-labelledby="warnings-title">
      <h2 id="warnings-title" class="panel-title">WARNINGS</h2>
      <Pager items={warnings} size={PANEL_PAGE_SIZE}>
        {#snippet children(items)}
          <div>
            {#each items as warning (warning.timeUtc + warning.text)}
              <LogLines title={warning.text} source={warning.source}>
                <span class="line">
                  <span class="mono muted">{whenLabel(warning.timeUtc, timeZone, nowMs)}</span>
                  <span><Pill pill={warningPill(warning.kind)} /></span>
                  <span>{warning.text}</span>
                </span>
              </LogLines>
            {:else}
              <p class="muted">No warnings.</p>
            {/each}
          </div>
        {/snippet}
      </Pager>
    </section>
  </div>
{/if}

<style>
  /* Sections stacked with even space */
  .server {
    display: flex;
    flex-direction: column;
    gap: 22px;
    max-width: var(--page-width);
  }

  /* Uptime track */
  .bar {
    position: relative;
    height: 22px;
    border: 1px solid var(--line);
    background: var(--background);
  }

  /* A stretch of time the server was up */
  .up,
  .swatch {
    background: var(--good);
  }

  /* Up stretch placed on the track */
  .up {
    position: absolute;
    top: 0;
    bottom: 0;
  }

  /* Start and end times under the track */
  .axis {
    display: flex;
    justify-content: space-between;
    margin-top: 6px;
  }

  /* Legend under the track */
  p {
    margin: 10px 0 0;
  }

  /* Legend color */
  .swatch {
    display: inline-block;
    width: 14px;
    height: 8px;
    margin-right: 6px;
  }

  /* One warning: time, kind pill, then the sentence */
  .line {
    display: grid;
    grid-template-columns: 110px 96px minmax(0, 1fr);
    align-items: center;
    gap: 12px;
    padding: 9px 0;
    border-top: 1px solid var(--line-soft);
  }

  /* On a phone the sentence gets its own row under the time and pill, so it isn't squeezed into a thin column */
  @media (max-width: 600px) {
    .line {
      grid-template-columns: 110px auto;
    }

    .line > :last-child {
      grid-column: 1 / -1;
    }
  }
</style>
