<script lang="ts">
  let { revealed = false }: { revealed?: boolean } = $props();
</script>

<footer
  class="footer flex-none grid place-items-center px-5 text-center h-[clamp(2.25rem,5dvh,3rem)] [@media(max-height:500px)]:h-[1.65rem]"
  class:footer--in={revealed}
>
  <p
    class="footer__text m-0 text-[0.8125rem] [@media(max-height:500px)]:text-[0.75rem] leading-[1.4] text-white/50 transition-opacity duration-500 ease-[var(--ease-out)] motion-reduce:opacity-100 motion-reduce:transition-none {revealed
      ? 'opacity-100'
      : 'opacity-0'}"
  >
    building with ❤️ from BLR and GNB
  </p>
</footer>
