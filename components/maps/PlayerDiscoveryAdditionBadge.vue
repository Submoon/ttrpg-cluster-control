<template>
  <g class="player-discovery-addition" aria-hidden="true">
    <circle r="10" />
    <path d="M-4 0H4 M0-4V4" />
  </g>
</template>

<style scoped>
.player-discovery-addition circle {
  fill: var(--ui-success);
  stroke: var(--map-bg);
  stroke-width: 2;
  pointer-events: all;
}

.player-discovery-addition path {
  fill: none;
  stroke: var(--map-bg);
  stroke-width: 2;
  stroke-linecap: round;
  pointer-events: none;
}
</style>
