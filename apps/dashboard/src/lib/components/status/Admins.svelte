<script lang="ts">
  import { onMount } from 'svelte';

  import type { AdminsView, KnownPlayer } from '#/lib/models/admins';

  /** Address of the admin list. */
  const ADMINS_URL = '/api/admins';

  /** The admin list and who can be added, once loaded. */
  let view = $state<AdminsView | null>(null);

  /** Steam ID picked in the list of players to add. */
  let picked = $state('');

  /** What went wrong the last time, or an empty text. */
  let problem = $state('');

  /** True while a change is being sent, so a double click can't send it twice. */
  let isBusy = $state(false);

  /** Name to show for a player: their character and Steam name, or the ID when the server never gave a name. */
  const nameOf = (player: { steamId: string; steamName: string | null; character: string | null }): string => {
    if (player.character !== null && player.steamName !== null) {
      return `${player.character} (${player.steamName})`;
    }
    return player.character ?? player.steamName ?? player.steamId;
  };

  /** Label of a player in the list to add from. */
  const optionLabel = (player: KnownPlayer): string => `${nameOf(player)} · ${player.steamId}`;

  /** Sends [method] for [steamId] to the admin list, then shows the list it answers with. */
  const change = async (method: 'POST' | 'DELETE', steamId: string): Promise<void> => {
    isBusy = true;
    problem = '';
    try {
      const response = await fetch(ADMINS_URL, {
        method,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ steamId }),
      });
      if (response.ok) {
        view = (await response.json()) as AdminsView;
        picked = '';
      } else {
        problem = await response.text();
      }
    } catch {
      problem = 'The dashboard did not answer.';
    } finally {
      isBusy = false;
    }
  };

  onMount(async () => {
    try {
      const response = await fetch(ADMINS_URL);
      view = response.ok ? ((await response.json()) as AdminsView) : null;
      problem = response.ok ? '' : await response.text();
    } catch {
      problem = 'The dashboard did not answer.';
    }
  });
</script>

<section class="panel" aria-labelledby="admins-title">
  <h2 id="admins-title" class="panel-title">ADMINS</h2>
  <p class="muted">
    Admins can use the game's console commands, such as kick and ban. The game checks the list when someone joins, so a
    change reaches a player the next time they connect. Only players who have been on this server can be made admins.
  </p>

  {#if view !== null}
    <div>
      {#each view.admins as admin (admin.steamId)}
        <span class="line">
          <span>{nameOf(admin)}</span>
          <code class="mono muted">{admin.steamId}</code>
          {#if view.canEdit}
            <button class="tap" type="button" disabled={isBusy} onclick={() => change('DELETE', admin.steamId)}>Remove</button>
          {/if}
        </span>
      {:else}
        <p class="muted">Nobody is an admin yet.</p>
      {/each}
    </div>

    {#if view.canEdit}
      <form
        onsubmit={(event) => {
          event.preventDefault();
          void change('POST', picked);
        }}
      >
        <label class="muted" for="admin-player">Make an admin</label>
        <select id="admin-player" bind:value={picked} disabled={isBusy || view.candidates.length === 0}>
          <option value="">{view.candidates.length === 0 ? 'Everyone the server knows is an admin' : 'Pick a player'}</option>
          {#each view.candidates as player (player.steamId)}
            <option value={player.steamId}>{optionLabel(player)}</option>
          {/each}
        </select>
        <button class="tap add" type="submit" disabled={isBusy || picked === ''}>Add admin</button>
      </form>
    {:else}
      <p class="muted">Admins can only be changed from the server PC.</p>
    {/if}
  {/if}

  {#if problem !== ''}
    <p class="problem" role="alert">{problem}</p>
  {/if}
</section>

<style>
  /* Text under a panel title */
  p {
    margin: 0 0 10px;
  }

  /* One admin: name, ID, then the remove button */
  .line {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto auto;
    align-items: center;
    gap: 4px 16px;
    padding: 9px 0;
    border-top: 1px solid var(--line-soft);
  }

  /* Picker for the player to add, on one row with its button, wrapping on a phone */
  form {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 12px;
    margin-top: 14px;
  }

  /* Player list matches the other fields, 44px tall for touch */
  select {
    flex: 1 1 260px;
    min-height: 44px;
    box-sizing: border-box;
    padding: 0 12px;
    border: 1px solid var(--line);
    background: var(--background);
    color: var(--text);
    font: inherit;
    font-size: 14px;
  }

  /* Add is the main action, so it uses the accent */
  .add {
    border-color: var(--ember);
    color: var(--ember);
  }

  /* A button that can't be used now */
  button:disabled {
    opacity: 0.5;
    cursor: default;
  }

  /* Message when a change failed */
  .problem {
    margin: 10px 0 0;
    color: var(--blood);
    font-size: 13px;
  }
</style>
