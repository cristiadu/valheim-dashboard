<script lang="ts">
  import { onMount } from 'svelte';

  import { resolve } from '$app/paths';
  import Pill from '#/lib/components/Pill';
  import { admins, changeAdmin, loadAdmins } from '#/lib/admins.svelte';
  import type { Snapshot } from '#/lib/models/snapshot';
  import { adminPill, playerPill } from '#/lib/pills';
  import { playersOf, profileAnchor } from '#/lib/players';

  /** The snapshot the profiles come from, and the page clock. */
  let { snapshot, nowMs }: { snapshot: Snapshot; nowMs: number } = $props();

  /** Profiles of the players who have been on the server, by Steam ID. */
  const profiles = $derived(new Map(playersOf(snapshot, nowMs).map((player) => [player.key, player])));

  /** Name to show for a player: their character and Steam name, or the ID when the server never gave a name. */
  const nameOf = (person: { steamId: string; steamName: string | null; character: string | null }): string => {
    if (person.character !== null && person.steamName !== null) {
      return `${person.character} (${person.steamName})`;
    }
    return person.character ?? person.steamName ?? person.steamId;
  };

  onMount(loadAdmins);
</script>

{#snippet who(person: { steamId: string; steamName: string | null; character: string | null })}
  {@const profile = profiles.get(person.steamId)}
  <span class="who">
    {#if profile}
      <span class="diamond" aria-hidden="true" style:background={profile.color}></span>
      <a href="{resolve('/vikings')}#{profileAnchor(profile.key)}" title="Open the profile on the Vikings tab">{nameOf(person)}</a>
      <Pill pill={playerPill(profile.isOnline)} />
    {:else}
      <span>{nameOf(person)}</span>
      <span class="muted">No profile yet</span>
    {/if}
  </span>
{/snippet}

<section class="panel" aria-labelledby="admins-title">
  <h2 id="admins-title" class="panel-title">ADMINS</h2>
  <p class="muted">
    Admins can use the game's console commands, such as kick and ban. The game checks the list when someone joins, so a
    change reaches a player the next time they connect. Only players who have been on this server can be made admins.
  </p>

  {#if admins.view !== null}
    {@const { canEdit } = admins.view}
    <div>
      {#each admins.view.admins as admin (admin.steamId)}
        <span class="line">
          {@render who(admin)}
          <span class="end">
            <Pill pill={adminPill()} />
            <code class="mono muted">{admin.steamId}</code>
            {#if canEdit}
              <button class="tap" type="button" disabled={admins.isBusy} onclick={() => changeAdmin('DELETE', admin.steamId)}>Remove admin</button>
            {/if}
          </span>
        </span>
      {:else}
        <p class="muted">Nobody is an admin yet.</p>
      {/each}
    </div>

    {#if canEdit}
      <h3 class="subtitle">PLAYERS WHO CAN BE MADE ADMIN</h3>
      <div>
        {#each admins.view.candidates as player (player.steamId)}
          <span class="line">
            {@render who(player)}
            <span class="end">
              <code class="mono muted">{player.steamId}</code>
              <button class="tap add" type="button" disabled={admins.isBusy} onclick={() => changeAdmin('POST', player.steamId)}>Make admin</button>
            </span>
          </span>
        {:else}
          <p class="muted">Everyone the server has seen is an admin.</p>
        {/each}
      </div>
    {:else}
      <p class="muted note">Only the owner can change admins. Sign in as the owner on the <a href="{resolve('/password')}">password page</a>, from the owner's own address.</p>
    {/if}
  {/if}

  {#if admins.problem !== ''}
    <p class="problem" role="alert">{admins.problem}</p>
  {/if}
</section>

<style>
  /* Text under a panel title */
  p {
    margin: 0 0 10px;
  }

  /* Heading of the second list, in the same small caps as a panel title but quieter */
  .subtitle {
    margin: 18px 0 4px;
    font-family: var(--font-heading);
    font-size: 12px;
    font-weight: 400;
    letter-spacing: 0.12em;
    color: var(--muted);
  }

  /* One player: who on the left, their ID and action on the right, wrapping on a phone */
  .line {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 6px 16px;
    padding: 9px 0;
    border-top: 1px solid var(--line-soft);
  }

  /* Name, online state and profile link */
  .who {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 10px;
    min-width: 0;
  }

  /* Small turned square in the player's color, as on their profile */
  .diamond {
    width: 10px;
    height: 10px;
    transform: rotate(45deg);
  }

  /* Badge, ID and button on the right of a line */
  .end {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 12px;
  }

  /* Make admin is the main action, so it uses the accent */
  .add {
    border-color: var(--ember);
    color: var(--ember);
  }

  /* A button that can't be used now */
  button:disabled {
    opacity: 0.5;
    cursor: default;
  }

  /* Why the lists can't be changed */
  .note {
    margin-top: 14px;
  }

  /* Message when a change failed */
  .problem {
    margin: 10px 0 0;
    color: var(--blood);
    font-size: 13px;
  }
</style>
