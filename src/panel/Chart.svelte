<script lang="ts" module>
  export interface Bar {
    label: string;
    /** Drawn above the line, and below it. */
    up: number;
    down?: number;
    /** What the bubble says, one line each. */
    details: { name: string; value: string; color?: string }[];
  }
</script>

<script lang="ts">
  import { average } from "./format.ts";

  interface Props {
    title: string;
    bars: Bar[];
    colors: { up: string; down?: string };
    /** Only whole numbers make sense. */
    whole?: boolean;
  }
  const { title, bars, colors, whole = false }: Props = $props();

  const HEIGHT = 200;
  const TOP = 10;
  const BOTTOM = 24;
  const LEFT = 40;
  let width = $state(0);
  let hovered = $state<number>();

  const max = $derived(Math.max(...bars.map(({ up }) => up), 0));
  const min = $derived(Math.max(...bars.map(({ down }) => down ?? 0), 0));
  const step = $derived(niceStep((max + min) / 4, whole));
  const above = $derived(Math.max(1, Math.ceil(max / step - 1e-9)));
  const below = $derived(Math.ceil(min / step - 1e-9));
  const scale = $derived((HEIGHT - TOP - BOTTOM) / ((above + below) * step));
  const zero = $derived(TOP + above * step * scale);
  const slot = $derived((width - LEFT) / Math.max(bars.length, 1));
  const thick = $derived(Math.max(2, Math.min(24, slot - 2)));
  /** One label out of a few, so that they never touch. */
  const every = $derived(Math.max(1, Math.ceil(64 / slot)));
  const ticks = $derived(Array.from({ length: above + below + 1 }, (_, index) => index - below));
  const x = (index: number) => LEFT + slot * (index + 0.5);

  function niceStep(rough: number, whole: boolean): number {
    if (rough <= 0) return 1;
    const power = 10 ** Math.floor(Math.log10(rough));
    const nice = ([1, 2, 5, 10].find((factor) => factor * power >= rough - 1e-9) ?? 10) * power;
    return whole ? Math.max(1, Math.round(nice)) : nice;
  }

  /** A bar whose far end is round. */
  function shape(index: number, height: number, up: boolean): string {
    const r = Math.min(4, thick / 2, height);
    const start = x(index) - thick / 2;
    const way = up ? -1 : 1;
    const base = zero + (below > 0 ? way : 0);
    const end = base + way * height;
    return `M${start} ${base}V${end - way * r}Q${start} ${end} ${start + r} ${end}H${start + thick - r}Q${start + thick} ${end} ${start + thick} ${end - way * r}V${base}Z`;
  }
</script>

<figure bind:clientWidth={width} onpointerleave={() => (hovered = undefined)}>
  {#if width > 0}
    <svg {width} height={HEIGHT} role="group" aria-label={title}>
      {#each ticks as tick (tick)}
        {const y = $derived(zero - tick * step * scale)}
        <line x1={LEFT} x2={width} y1={y} y2={y} class={{ zero: tick === 0 }} />
        <text x={LEFT - 8} y={y + 4} text-anchor="end">{average(Math.abs(tick * step), 1)}</text>
      {/each}
      {#each bars as bar, index (index)}
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <g
          role="img"
          tabindex="0"
          class={{ faded: hovered !== undefined && hovered !== index }}
          aria-label="{bar.label}: {bar.details.map(({ name, value }) => `${name} ${value}`).join(', ')}"
          onpointerenter={() => (hovered = index)}
          onfocus={() => (hovered = index)}
          onblur={() => (hovered = undefined)}
        >
          <rect x={LEFT + slot * index} y="0" width={slot} height={HEIGHT} fill="transparent" />
          {#if bar.up > 0}<path d={shape(index, bar.up * scale, true)} fill={colors.up} />{/if}
          {#if bar.down}<path d={shape(index, bar.down * scale, false)} fill={colors.down} />{/if}
        </g>
        {#if index % every === 0}
          <text
            x={x(index) > width - 24 ? width : x(index)}
            y={HEIGHT - 6}
            text-anchor={x(index) > width - 24 ? "end" : "middle"}>{bar.label}</text
          >
        {/if}
      {/each}
    </svg>
    {#if hovered !== undefined && bars[hovered]}
      {const bar = $derived(bars[hovered])}
      <div
        class="bubble"
        style:left="{x(hovered)}px"
        style:translate={x(hovered) > width - 110 ? "-100%" : x(hovered) < 110 ? "0" : "-50%"}
      >
        <span class="soft">{bar?.label}</span>
        {#each bar?.details ?? [] as { name, value, color } (name)}
          <span>
            {#if color}<i style:background={color}></i>{/if}
            <b>{value}</b> <span class="soft">{name}</span>
          </span>
        {/each}
      </div>
    {/if}
  {/if}
</figure>

<style>
  figure {
    position: relative;
    margin: 0;
    height: 200px;
  }
  svg {
    display: block;
  }
  line {
    stroke: var(--line);
  }
  line.zero {
    stroke: var(--soft);
  }
  text {
    fill: var(--soft);
    font-size: 12px;
  }
  g {
    outline: none;
    transition: opacity 0.1s;
  }
  g.faded {
    opacity: 0.45;
  }
  g:focus-visible rect {
    stroke: var(--accent);
    stroke-width: 2;
  }
  .bubble {
    position: absolute;
    bottom: calc(100% - 4px);
    z-index: 1;
    display: grid;
    padding: 8px 12px;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: var(--raised);
    font-size: 13px;
    white-space: nowrap;
    pointer-events: none;
  }
  .bubble b {
    font-size: 15px;
  }
  .bubble i {
    display: inline-block;
    width: 12px;
    height: 3px;
    margin-right: 4px;
    border-radius: 2px;
    vertical-align: middle;
  }
</style>
