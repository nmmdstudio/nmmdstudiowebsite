<script lang="ts">
  let { revealed = false }: { revealed?: boolean } = $props();
</script>

<footer class="footer" class:footer--in={revealed}>
  <p class="footer__text">building with ❤️ from BLR and GNB</p>
</footer>

<style>
  .footer {
    flex: 0 0 auto;
    height: clamp(2.25rem, 5dvh, 3rem);
    display: grid;
    place-items: center;
    padding: 0 1.25rem;
    text-align: center;
  }

  .footer__text {
    margin: 0;
    font-size: 0.8125rem;
    line-height: 1.4;
    color: rgb(255 255 255 / 0.5);
    opacity: 0;
    transition: opacity 0.5s var(--ease-out);
  }

  .footer--in .footer__text {
    opacity: 1;
  }

  @media (max-height: 500px) {
    .footer {
      height: 1.65rem;
    }

    .footer__text {
      font-size: 0.75rem;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .footer__text {
      opacity: 1;
      transition: none;
    }
  }
</style>
