<script lang="ts">
  import { onMount, tick } from 'svelte';

  import { page } from '$app/state';
  import { admins, loadAdmins } from '#/lib/admins.svelte';
  import NoData from '#/lib/components/NoData';
  import TimeLanes from '#/lib/components/TimeLanes';
  import VikingCard from '#/lib/components/vikings/VikingCard';
  import { live, useSnapshot } from '#/lib/live.svelte';
  import { playersOf } from '#/lib/players';
  import { viewerTimeZone } from '#/lib/time';

  /** Getter for the snapshot the layout shares. */
  const getSnapshot = useSnapshot();

  /** Current snapshot. */
  const snapshot = $derived(getSnapshot());

  /** Viewer's time zone from the browser. */
  const timeZone = viewerTimeZone();

  /** Players at the page clock. */
  const players = $derived(live.nowMs === null ? [] : playersOf(snapshot, live.nowMs));

  /** True once the page went to the card a link named, so a later change to the list doesn't scroll again. */
  let hasScrolled = false;

  /** Scrolls to the card the address names, such as `#viking-Steam_76561198000000001`, once the cards are drawn. */
  const scrollToProfile = async (): Promise<void> => {
    await tick();
    document.getElementById(page.url.hash.slice(1))?.scrollIntoView();
  };

  onMount(loadAdmins);

  // The cards only exist in the browser, after the page clock starts, so a link straight to one waits for them.
  $effect(() => {
    if (players.length > 0 && !hasScrolled) {
      hasScrolled = true;
      void scrollToProfile();
    }
  });
</script>

{#if snapshot.sessions.length === 0}
  <NoData />
{:else if live.nowMs !== null}
  <div class="vikings">
    {#if admins.problem !== ''}
      <p class="problem" role="alert">{admins.problem}</p>
    {/if}
    <section class="panel" aria-labelledby="lanes-title">
      <h2 id="lanes-title" class="panel-title">ONLINE IN THE LAST 24 HOURS</h2>
      <TimeLanes {players} {snapshot} nowMs={live.nowMs} {timeZone} />
    </section>
    {#each players as player (player.key)}
      <VikingCard {player} {snapshot} {timeZone} />
    {/each}
  </div>
{/if}

<style>
  /* Lanes above the cards */
  .vikings {
    display: flex;
    flex-direction: column;
    gap: 22px;
    max-width: var(--page-width);
  }

  /* Message when the admin list could not be read or changed */
  .problem {
    margin: 0;
    color: var(--blood);
    font-size: 13px;
  }
</style>
