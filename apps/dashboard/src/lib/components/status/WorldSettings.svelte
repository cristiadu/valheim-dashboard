<script lang="ts">
  import { onMount } from 'svelte';

  import { resolve } from '$app/paths';
  import {
    COMBAT_OPTIONS,
    DEATH_PENALTY_OPTIONS,
    PORTALS_OPTIONS,
    PRESET_OPTIONS,
    RAIDS_OPTIONS,
    RESOURCES_OPTIONS,
    SETKEY_OPTIONS,
    type SettingOption,
    type WorldSettings,
  } from '#/lib/models/world-settings';
  import { loadWorldSettings, saveWorldSettings, worldSettings } from '#/lib/world-settings.svelte';

  /** The form, copied from the start file once it has loaded. Null until then. */
  let form = $state<WorldSettings | null>(null);

  /** Words for a slider value, or Default when the launch line leaves it off. */
  const labelOf = <T extends string>(value: T | null, options: SettingOption<T>[]): string =>
    options.find((option) => option.value === value)?.label ?? 'Default';

  /** Sets a slider from its select, where an empty or unknown choice means the launch line omits it. */
  const choose = (key: 'preset' | 'combat' | 'deathpenalty' | 'resources' | 'raids' | 'portals', value: string): void => {
    if (form === null) {
      return;
    }
    if (key === 'preset') {
      form.preset = PRESET_OPTIONS.find((option) => option.value === value)?.value ?? null;
    } else if (key === 'combat') {
      form.combat = COMBAT_OPTIONS.find((option) => option.value === value)?.value ?? null;
    } else if (key === 'deathpenalty') {
      form.deathpenalty = DEATH_PENALTY_OPTIONS.find((option) => option.value === value)?.value ?? null;
    } else if (key === 'resources') {
      form.resources = RESOURCES_OPTIONS.find((option) => option.value === value)?.value ?? null;
    } else if (key === 'raids') {
      form.raids = RAIDS_OPTIONS.find((option) => option.value === value)?.value ?? null;
    } else {
      form.portals = PORTALS_OPTIONS.find((option) => option.value === value)?.value ?? null;
    }
  };

  /** What the last save did, in a sentence. */
  const outcomeText = (outcome: 'saved' | 'restarted' | 'waiting'): string => {
    if (outcome === 'restarted') {
      return 'Saved. The server is restarting with these options, after it saves the world.';
    }
    if (outcome === 'waiting') {
      return 'Saved. Someone is online, so the server will restart once nobody is.';
    }
    return 'Saved. The server is stopped, so it stays stopped and uses these the next time it starts.';
  };

  /** Saves the form and shows the start file as it is afterwards. */
  const save = async (): Promise<void> => {
    if (form === null) {
      return;
    }
    await saveWorldSettings(form);
    if (worldSettings.view !== null) {
      form = { ...worldSettings.view.settings };
    }
  };

  onMount(async () => {
    await loadWorldSettings();
    if (worldSettings.view !== null) {
      form = { ...worldSettings.view.settings };
    }
  });
</script>

<section class="panel" aria-labelledby="world-settings-title">
  <h2 id="world-settings-title" class="panel-title">WORLD SETTINGS</h2>
  <p class="muted">
    These are the options the dedicated server reads when it starts: the world preset, the sliders and the checkboxes.
    There is no day-only option. A save is written into the start file now. The server restarts to use it only when
    nobody is online, and a stopped server stays stopped. A Steam update can replace the start file, so check this
    again after one.
  </p>

  {#if worldSettings.view !== null && form !== null}
    {@const view = worldSettings.view}
    {#if view.canEdit}
      <div class="fields">
        <label>
          <span>Preset</span>
          <select value={form.preset ?? ''} onchange={(event) => choose('preset', event.currentTarget.value)}>
            <option value="">Leave the world's own</option>
            {#each PRESET_OPTIONS as option (option.value)}
              <option value={option.value}>{option.label}</option>
            {/each}
          </select>
        </label>
        <label>
          <span>Combat</span>
          <select value={form.combat ?? ''} onchange={(event) => choose('combat', event.currentTarget.value)}>
            <option value="">Default</option>
            {#each COMBAT_OPTIONS as option (option.value)}
              <option value={option.value}>{option.label}</option>
            {/each}
          </select>
        </label>
        <label>
          <span>Death penalty</span>
          <select value={form.deathpenalty ?? ''} onchange={(event) => choose('deathpenalty', event.currentTarget.value)}>
            <option value="">Default</option>
            {#each DEATH_PENALTY_OPTIONS as option (option.value)}
              <option value={option.value}>{option.label}</option>
            {/each}
          </select>
        </label>
        <label>
          <span>Resources</span>
          <select value={form.resources ?? ''} onchange={(event) => choose('resources', event.currentTarget.value)}>
            <option value="">Default</option>
            {#each RESOURCES_OPTIONS as option (option.value)}
              <option value={option.value}>{option.label}</option>
            {/each}
          </select>
        </label>
        <label>
          <span>Raids</span>
          <select value={form.raids ?? ''} onchange={(event) => choose('raids', event.currentTarget.value)}>
            <option value="">Default</option>
            {#each RAIDS_OPTIONS as option (option.value)}
              <option value={option.value}>{option.label}</option>
            {/each}
          </select>
        </label>
        <label>
          <span>Portals</span>
          <select value={form.portals ?? ''} onchange={(event) => choose('portals', event.currentTarget.value)}>
            <option value="">Default</option>
            {#each PORTALS_OPTIONS as option (option.value)}
              <option value={option.value}>{option.label}</option>
            {/each}
          </select>
        </label>
      </div>
      <div class="keys">
        {#each SETKEY_OPTIONS as option (option.key)}
          <label>
            <input
              type="checkbox"
              checked={form[option.key]}
              onchange={(event) => {
                if (form !== null) {
                  form[option.key] = event.currentTarget.checked;
                }
              }}
            />
            <span>{option.label}</span>
            <span class="muted">{option.detail}</span>
          </label>
        {/each}
      </div>
      <button class="tap" type="button" disabled={worldSettings.isBusy} onclick={save}>Save world settings</button>
      {#if view.outcome !== null}
        <p class="muted">{outcomeText(view.outcome)}</p>
      {:else if view.waiting}
        <p class="muted">A restart is waiting until nobody is online.</p>
      {/if}
    {:else}
      <dl>
        <div><dt>Preset</dt><dd>{labelOf(form.preset, PRESET_OPTIONS)}</dd></div>
        <div><dt>Combat</dt><dd>{labelOf(form.combat, COMBAT_OPTIONS)}</dd></div>
        <div><dt>Death penalty</dt><dd>{labelOf(form.deathpenalty, DEATH_PENALTY_OPTIONS)}</dd></div>
        <div><dt>Resources</dt><dd>{labelOf(form.resources, RESOURCES_OPTIONS)}</dd></div>
        <div><dt>Raids</dt><dd>{labelOf(form.raids, RAIDS_OPTIONS)}</dd></div>
        <div><dt>Portals</dt><dd>{labelOf(form.portals, PORTALS_OPTIONS)}</dd></div>
      </dl>
      <p class="muted">
        {SETKEY_OPTIONS.filter((option) => form?.[option.key]).map((option) => option.label).join(', ') || 'No checkboxes on.'}
      </p>
      <p class="muted note">
        Only the owner can change world settings. Sign in as the owner on the <a href={resolve('/password')}>password page</a>, from the owner's own address.
      </p>
    {/if}
  {/if}

  {#if worldSettings.problem !== ''}
    <p class="problem" role="alert">{worldSettings.problem}</p>
  {/if}
</section>

<style>
  /* Text under a panel title */
  p {
    margin: 0 0 10px;
  }

  /* Sliders in two columns on a wide page */
  .fields {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    gap: 12px 16px;
    margin-bottom: 14px;
  }

  /* A slider's name over its select */
  .fields label {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  /* Selects match the other form fields */
  select {
    min-height: 44px;
    padding: 0 12px;
    border: 1px solid var(--line);
    background: var(--background);
    color: var(--text);
    font: inherit;
    font-size: 14px;
  }

  /* One checkbox, its name and what it does */
  .keys {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-bottom: 14px;
  }

  .keys label {
    display: grid;
    grid-template-columns: 24px 1fr;
    column-gap: 8px;
    align-items: baseline;
  }

  .keys input {
    grid-row: span 2;
    width: 18px;
    height: 18px;
    margin: 0;
  }

  .keys .muted {
    grid-column: 2;
  }

  /* The current values, for someone who cannot change them */
  dl {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
    gap: 8px 16px;
    margin: 0 0 10px;
  }

  dl div {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    border-top: 1px solid var(--line-soft);
    padding-top: 6px;
  }

  dt {
    color: var(--muted);
  }

  dd {
    margin: 0;
  }

  /* A save the server refused */
  .problem {
    color: var(--blood);
  }
</style>
