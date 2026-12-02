<template>
  <g class="player-discovery-addition" aria-hidden="true">
    <circle r="6.5" />
    <path d="M-3 0H3 M0-3V3" />
  </g>
</template>

<style scoped>
.player-discovery-addition circle {
  fill: var(--ui-success);
  stroke: var(--map-bg);
  stroke-width: 1.5;
  pointer-events: all;
}

.player-discovery-addition path {
  fill: none;
  stroke: var(--map-bg);
  stroke-width: 1.5;
  stroke-linecap: round;
  pointer-events: none;
}
</style>
